"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export default function CatalogError({ reset }: { reset: () => void }) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();

    return (
        <main className="mx-auto max-w-2xl px-6 pb-24 pt-32 text-center">
            <h1 className="text-2xl font-light">Ürünler yüklenemedi</h1>
            <p role="status" className="mt-3 text-sm text-gray-600">
                {pending ? "Ürünler yeniden yükleniyor…" : "Koleksiyonu yeniden yüklemeyi deneyebilirsiniz."}
            </p>
            <button
                type="button"
                disabled={pending}
                onClick={() => startTransition(() => { router.refresh(); reset(); })}
                className="mt-6 min-h-11 rounded bg-primary px-6 text-sm font-semibold text-white disabled:opacity-60"
            >
                Tekrar dene
            </button>
        </main>
    );
}
