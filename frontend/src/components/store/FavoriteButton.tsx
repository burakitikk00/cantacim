"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Heart } from "lucide-react";
import { toggleFavorite } from "@/actions/favorite";
import AuthSidebar from "../auth/AuthSidebar";

// ─── GLOBAL CACHE ─────────────────────────────────────
// Tüm FavoriteButton'lar tek bir API çağrısını paylaşır
let cachedFavoriteIds: string[] | null = null;
let fetchPromise: Promise<string[]> | null = null;

async function fetchFavoriteIds(): Promise<string[]> {
    // Zaten bir istek devam ediyorsa onu bekle (dedup)
    if (fetchPromise) return fetchPromise;

    // Cache geçerliyse kullan
    if (cachedFavoriteIds !== null) return cachedFavoriteIds;

    // Yeni istek başlat
    fetchPromise = fetch("/api/favorites")
        .then(res => {
            if (!res.ok) return [];
            return res.json();
        })
        .then(data => {
            cachedFavoriteIds = data.ids || [];
            fetchPromise = null;
            return cachedFavoriteIds!;
        })
        .catch(() => {
            fetchPromise = null;
            return [];
        });

    return fetchPromise;
}

/** Cache'i temizle (favori ekle/çıkar sonrası) */
function invalidateFavoriteCache() {
    cachedFavoriteIds = null;
    fetchPromise = null;
}
// ──────────────────────────────────────────────────────

interface FavoriteButtonProps {
    productId: string;
    className?: string;
    iconSize?: string;
    /** 
     * "overlay" = circular button on product card images
     * "detail" = square button on product detail page
     */
    variant?: "overlay" | "detail";
}

export default function FavoriteButton({
    productId,
    className,
    iconSize = "text-lg",
    variant = "overlay",
}: FavoriteButtonProps) {
    const { status } = useSession();
    const [isFavorited, setIsFavorited] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isAuthOpen, setIsAuthOpen] = useState(false);
    const [error, setError] = useState(false);

    // Load favorited state from global cache (tek API çağrısı)
    useEffect(() => {
        if (status === "authenticated") {
            fetchFavoriteIds().then(ids => {
                setIsFavorited(ids.includes(productId));
            });
        }
    }, [status, productId]);

    useEffect(() => {
        if (!error) return;
        const timer = setTimeout(() => setError(false), 4000);
        return () => clearTimeout(timer);
    }, [error]);

    // favoriteChanged event'ını dinle → cache'i temizle ve yeniden çek
    useEffect(() => {
        const handler = () => {
            invalidateFavoriteCache();
            if (status === "authenticated") {
                fetchFavoriteIds().then(ids => {
                    setIsFavorited(ids.includes(productId));
                });
            }
        };
        window.addEventListener("favoriteChanged", handler);
        return () => window.removeEventListener("favoriteChanged", handler);
    }, [status, productId]);

    const handleClick = useCallback(async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (status === "unauthenticated") {
            setIsAuthOpen(true);
            return;
        }

        if (isLoading || status === "loading") return;

        setIsLoading(true);
        setError(false);

        // Optimistic update
        const previousState = isFavorited;
        setIsFavorited(!isFavorited);

        try {
            const result = await toggleFavorite(productId);
            if (result.error) {
                setIsFavorited(previousState);
                setError(true);
                return;
            }
            // Cache'i temizle ve event gönder
            invalidateFavoriteCache();
            window.dispatchEvent(new CustomEvent("favoriteChanged"));
        } catch {
            setIsFavorited(previousState);
            setError(true);
        } finally {
            setIsLoading(false);
        }
    }, [status, isLoading, isFavorited, productId]);

    const overlayClasses = `absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full shadow-sm backdrop-blur ${isFavorited
        ? "bg-red-50 text-red-500"
        : "bg-white/90 text-primary hover:bg-red-50 hover:text-red-500"
        }`;

    const detailClasses = `size-14 md:size-16 border-2 rounded-lg flex items-center justify-center ${isFavorited
        ? "border-red-200 bg-red-50 text-red-500"
        : "border-gray-100 hover:border-gray-200 hover:bg-gray-50"
        }`;

    return (
        <>
            <button
                type="button"
                onClick={handleClick}
                disabled={isLoading || status === "loading"}
                aria-busy={isLoading}
                aria-pressed={isFavorited}
                aria-label="Favori"
                className={`${className || (variant === "overlay" ? overlayClasses : detailClasses)} z-10 transition-[color,background-color,border-color,scale] duration-[120ms] motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
                title={isFavorited ? "Favorilerden kaldır" : "Favorilere ekle"}
            >
                <Heart aria-hidden="true" size="1em" strokeWidth={1.6} className={`${iconSize} ${isFavorited ? "fill-current" : ""}`} />
            </button>
            <span role="status" className="sr-only">{error ? "Favori güncellenemedi. Tekrar deneyin." : ""}</span>
            {error && <span aria-hidden="true" className="pointer-events-none fixed bottom-5 left-1/2 z-[80] w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-lg bg-primary px-4 py-2.5 text-center text-xs text-white shadow-lg">Favori güncellenemedi. Tekrar deneyin.</span>}
            <AuthSidebar isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
        </>
    );
}
