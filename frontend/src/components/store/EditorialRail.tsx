"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import EditorialProductCard, { type EditorialProduct } from "./EditorialProductCard";

export default function EditorialRail({ products }: { products: EditorialProduct[] }) {
    const rail = useRef<HTMLDivElement>(null);
    const [edges, setEdges] = useState({ start: true, end: true });

    useEffect(() => {
        const node = rail.current;
        if (!node) return;

        const update = () => setEdges({ start: node.scrollLeft < 2, end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 2 });
        const observer = new ResizeObserver(update);
        observer.observe(node);
        node.addEventListener("scroll", update, { passive: true });
        update();
        return () => {
            observer.disconnect();
            node.removeEventListener("scroll", update);
        };
    }, []);

    function advance(direction: -1 | 1) {
        const node = rail.current;
        if (!node) return;
        node.scrollBy({ left: direction * node.clientWidth * 0.96, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }

    if (!products.length) return null;

    return (
        <section className="editorial-bestsellers" aria-labelledby="bestsellers-title">
            <div className="editorial-section-head">
                <h2 id="bestsellers-title">En çok satanlar</h2>
                <Link href="/urunler" className="editorial-text-link">Tüm koleksiyon <ArrowRight size={18} /></Link>
            </div>
            <div className="editorial-rail" id="bestsellers" ref={rail}>
                {products.map((product) => <EditorialProductCard key={product.id} product={product} />)}
            </div>
            <div className="editorial-rail-controls">
                <button type="button" className="store-icon-button" aria-controls="bestsellers" aria-label="Önceki ürünler" disabled={edges.start} onClick={() => advance(-1)}><ArrowLeft size={20} /></button>
                <button type="button" className="store-icon-button" aria-controls="bestsellers" aria-label="Sonraki ürünler" disabled={edges.end} onClick={() => advance(1)}><ArrowRight size={20} /></button>
            </div>
        </section>
    );
}
