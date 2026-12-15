"use client";

import { useId } from "react";
import { usePathname, useRouter } from "next/navigation";
import AuthForm from "./AuthForm";
import StoreDrawer from "../store/StoreDrawer";

export default function AuthSidebar({ isOpen, onClose, destination = "account" }: {
    isOpen: boolean;
    onClose: () => void;
    destination?: "account" | "/sepet" | "/hesap/favorilerim";
}) {
    const id = useId();
    const router = useRouter();
    const pathname = usePathname();
    const heading = destination === "/sepet" ? "Sepetim" : destination === "/hesap/favorilerim" ? "Favorilerim" : "Hesabım";

    return (
        <StoreDrawer id={id} open={isOpen} title={heading} onDismiss={onClose} side="right">
            <div className="store-auth-content">
                <AuthForm isModal redirectTo={destination === "account" ? pathname : destination} onSuccess={() => {
                    onClose();
                    if (destination !== "account") router.push(destination);
                    router.refresh();
                }} />
            </div>
        </StoreDrawer>
    );
}
