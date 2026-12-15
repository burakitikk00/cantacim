"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export default function StoreDrawer({ id, open, title, onDismiss, children, side = "left" }: {
    id: string;
    open: boolean;
    title: string;
    onDismiss: () => void;
    children: ReactNode;
    side?: "left" | "right";
}) {
    const ref = useRef<HTMLDialogElement>(null);

    useLayoutEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            id={id}
            ref={ref}
            aria-labelledby={id + "-title"}
            className="store-drawer"
            data-side={side}
            onCancel={event => { event.preventDefault(); onDismiss(); }}
            onClick={event => { if (event.target === event.currentTarget) onDismiss(); }}
        >
            <div className="store-drawer-inner">
                <header className="store-drawer-header">
                    <h2 id={id + "-title"}>{title}</h2>
                    <button autoFocus type="button" className="store-icon-button" aria-label="Kapat" onClick={onDismiss}><X size={20} /></button>
                </header>
                {children}
            </div>
        </dialog>
    );
}
