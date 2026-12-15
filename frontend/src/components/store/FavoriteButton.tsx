"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { useSession } from "next-auth/react";
import { toggleFavorite } from "@/actions/favorite";
import AuthSidebar from "../auth/AuthSidebar";

let cache: { owner: string; request: Promise<string[]> } | null = null;

function favoriteIds(owner: string) {
    if (cache?.owner === owner) return cache.request;

    const request = fetch("/api/favorites")
        .then(async response => {
            if (!response.ok) throw new Error("Favoriler yüklenemedi.");
            return (await response.json()).ids as string[];
        })
        .catch(() => {
            if (cache?.request === request) cache = null;
            return [];
        });

    cache = { owner, request };
    return request;
}

export default function FavoriteButton({ productId, className, iconSize = "text-lg", variant = "overlay" }: {
    productId: string;
    className?: string;
    iconSize?: string;
    variant?: "overlay" | "detail";
}) {
    const { data: session, status } = useSession();
    const owner = session?.user?.email;
    const [isFavorited, setIsFavorited] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [auth, setAuth] = useState<"idle" | "open" | "closed">("idle");

    useEffect(() => {
        if (!owner) return;
        let current = true;
        let version = 0;

        function update() {
            const expected = ++version;
            void favoriteIds(owner!).then(ids => {
                if (current && version === expected) setIsFavorited(ids.includes(productId));
            });
        }

        function onFavoriteChanged(event: Event) {
            const detail = (event as CustomEvent<{ productId: string; isFavorited: boolean }>).detail;
            if (!detail) {
                update();
            } else if (detail.productId === productId) {
                version++;
                setIsFavorited(detail.isFavorited);
            }
        }

        update();
        window.addEventListener("favoriteChanged", onFavoriteChanged);
        return () => {
            current = false;
            window.removeEventListener("favoriteChanged", onFavoriteChanged);
        };
    }, [owner, productId]);

    async function handleClick(event: React.MouseEvent) {
        event.preventDefault();
        event.stopPropagation();
        if (status === "loading" || isLoading) return;
        if (!owner) {
            setAuth("open");
            return;
        }

        const previous = isFavorited;
        setIsFavorited(!previous);
        setIsLoading(true);
        try {
            const result = await toggleFavorite(productId);
            if (result.error) {
                setIsFavorited(previous);
                return;
            }
            const selected = result.action === "added";
            setIsFavorited(selected);
            cache = null;
            window.dispatchEvent(new CustomEvent("favoriteChanged", { detail: { productId, isFavorited: selected } }));
        } catch {
            setIsFavorited(previous);
        } finally {
            setIsLoading(false);
        }
    }

    const selected = Boolean(owner) && isFavorited;
    const label = selected ? "Favorilerden kaldır" : "Favorilere ekle";

    return (
        <>
            <button
                type="button"
                aria-pressed={selected}
                aria-label={label}
                aria-busy={status === "loading" || isLoading || undefined}
                onClick={handleClick}
                className={`store-favorite store-favorite--${variant} ${className ?? ""}`}
            >
                <Heart className={iconSize} aria-hidden="true" strokeWidth={1.65} />
            </button>
            {auth !== "idle" && <AuthSidebar isOpen={auth === "open"} onClose={() => setAuth("closed")} />}
        </>
    );
}
