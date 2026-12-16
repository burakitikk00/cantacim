"use client";

import { useState, type ImgHTMLAttributes } from "react";
import { IMAGE_FALLBACK_SRC } from "@/lib/image-helpers";

type ProductImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onLoad" | "onError"> & {
    src?: string;
    retainPrevious?: boolean;
};

export default function ImageWithPlaceholder({ src, alt, className, retainPrevious = false, ...props }: ProductImageProps) {
    const [result, setResult] = useState<{ src: string; loaded: boolean } | null>(null);
    const [gallery, setGallery] = useState<{ current: string; previous?: string } | null>(null);
    const loaded = !!src && result?.src === src && result.loaded;
    const failed = !src || src === IMAGE_FALLBACK_SRC || (result?.src === src && !result.loaded);
    const pending = !loaded && !failed;
    const underlay = retainPrevious && !failed && (loaded ? gallery?.previous : gallery?.current);
    const imageClass = `absolute inset-0 h-full w-full object-cover ${className ?? ""}`;

    function settle(image: HTMLImageElement) {
        if (!src || !image.isConnected) return;
        const loaded = image.naturalWidth > 0;
        setResult(previous => previous?.src === src && previous.loaded === loaded ? previous : { src, loaded });
        if (loaded && retainPrevious) {
            setGallery(previous => previous?.current === src ? previous : { current: src, previous: previous?.current });
        }
    }

    return (
        <>
            {failed && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={IMAGE_FALLBACK_SRC} alt={alt ? `${alt} — görsel mevcut değil` : ""} className="absolute inset-0 h-full w-full bg-primary/5 object-contain" />
            )}
            {underlay && underlay !== src && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={underlay} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
            )}
            {!failed && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    {...props}
                    key={src}
                    ref={image => { if (image?.complete && !loaded) settle(image); }}
                    src={src}
                    alt={alt}
                    onLoad={event => settle(event.currentTarget)}
                    onError={event => settle(event.currentTarget)}
                    className={`${imageClass} transition-[opacity,scale] duration-[160ms] ease-out motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
                />
            )}
            {retainPrevious && (
                <span role="status" className={pending ? "absolute bottom-3 left-3 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-primary" : "sr-only"}>
                    {pending ? "Görsel yükleniyor…" : failed ? "Görsel mevcut değil." : ""}
                </span>
            )}
        </>
    );
}
