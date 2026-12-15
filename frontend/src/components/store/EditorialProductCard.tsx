"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Diamond } from "lucide-react";
import FavoriteButton from "./FavoriteButton";

export interface EditorialProduct {
    id: string;
    slug: string;
    name: string;
    brand: string;
    price: string;
    oldPrice?: string;
    discount?: string;
    img: string;
    alternate?: string;
}

export default function EditorialProductCard({ product, priority = false }: { product: EditorialProduct; priority?: boolean }) {
    const [previewRequested, setPreviewRequested] = useState(false);
    const [previewReady, setPreviewReady] = useState(false);
    const [imageFailed, setImageFailed] = useState(false);
    const hasImage = product.img !== "/placeholder.jpg" && !imageFailed;

    return (
        <article className="editorial-card">
            <Link
                href={`/urunler/${product.slug}`}
                className="editorial-card-link"
                onPointerEnter={(event) => { if (event.pointerType === "mouse") setPreviewRequested(true); }}
            >
                <div className="editorial-card-media">
                    {hasImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="editorial-card-primary" src={product.img} alt="" loading={priority ? "eager" : "lazy"} decoding="async" onError={() => setImageFailed(true)} />
                    ) : <Diamond size={28} strokeWidth={1} className="editorial-placeholder" aria-hidden />}
                    {product.alternate && previewRequested && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="editorial-card-alt" data-ready={previewReady} src={product.alternate} alt="" onLoad={() => setPreviewReady(true)} decoding="async" />
                    )}
                    <span className="editorial-card-arrow" aria-hidden><ArrowUpRight size={17} /></span>
                </div>
                <div className="editorial-card-copy">
                    <p className="editorial-card-brand">{product.brand}</p>
                    <h3>{product.name}</h3>
                    <div className="editorial-card-prices">
                        <span>{product.price}</span>
                        {product.oldPrice && <del>{product.oldPrice}</del>}
                        {product.discount && <span className="editorial-card-discount">{product.discount}</span>}
                    </div>
                </div>
            </Link>
            <FavoriteButton productId={product.id} />
        </article>
    );
}
