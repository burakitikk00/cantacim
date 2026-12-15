"use client";

import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Diamond, X } from "lucide-react";
import { getImageSrc } from "@/lib/image-helpers";

type Point = { x: number; y: number };
type View = Point & { scale: number };
const origin: View = { scale: 1, x: 0, y: 0 };
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const center = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const constrain = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

function GalleryStage({ name, images, index, onSelect, onOpen, onMeasure, full = false }: {
    name: string;
    images: string[];
    index: number;
    onSelect: (index: number) => void;
    onOpen?: () => void;
    onMeasure: (ratio: number) => void;
    full?: boolean;
}) {
    const frame = useRef<HTMLDivElement>(null);
    const track = useRef<HTMLDivElement>(null);
    const previousIndex = useRef(index);
    const photoAnimation = useRef<Animation | null>(null);
    const activeImage = useRef<HTMLImageElement>(null);
    const view = useRef<View>(origin);
    const points = useRef(new Map<number, Point>());
    const drag = useRef<{ start: Point; view: View; time: number; shift: number } | null>(null);
    const pinch = useRef<{ midpoint: Point; span: number; view: View } | null>(null);
    const offset = useRef(0);
    const moved = useRef(false);
    const touchHandled = useRef(false);
    const [zoomed, setZoomed] = useState(false);

    function position(next: number, shift = 0, direct = false) {
        const rail = track.current;
        if (!rail) return;
        rail.dataset.dragging = String(direct);
        rail.style.transform = `translate3d(calc(${next * -100}% + ${shift}px), 0, 0)`;
    }

    function setView(next: View, direct = false) {
        const image = activeImage.current;
        const bounds = frame.current?.getBoundingClientRect();
        if (!image || !bounds) return;
        let width = bounds.width;
        let height = bounds.height;
        if (image.naturalWidth && image.naturalHeight) {
            const ratio = image.naturalWidth / image.naturalHeight;
            width = Math.min(width, height * ratio);
            height = width / ratio;
        }
        if (next.scale <= 1.015) next = origin;
        const nextView = {
            scale: next.scale,
            x: constrain(next.x, Math.max(0, (width * next.scale - bounds.width) / 2)),
            y: constrain(next.y, Math.max(0, (height * next.scale - bounds.height) / 2)),
        };
        if ((view.current.scale > 1) !== (nextView.scale > 1)) setZoomed(nextView.scale > 1);
        view.current = nextView;
        image.dataset.direct = String(direct);
        image.style.transform = `translate3d(${nextView.x}px, ${nextView.y}px, 0) scale(${nextView.scale})`;
    }

    const measurePhoto = useCallback((image: HTMLImageElement) => {
        if (image === activeImage.current && image.naturalWidth && image.naturalHeight) {
            onMeasure(image.naturalWidth / image.naturalHeight);
        }
    }, [onMeasure]);

    useLayoutEffect(() => {
        const rail = track.current;
        if (!rail) return;
        const delta = index - previousIndex.current;
        previousIndex.current = index;
        const jump = Math.abs(delta) > 1;
        photoAnimation.current?.cancel();
        rail.dataset.dragging = String(jump);
        rail.style.transform = `translate3d(${index * -100}%, 0, 0)`;
        view.current = origin;
        offset.current = 0;
        setZoomed(false);
        for (const image of rail.querySelectorAll("img[style]")) image.removeAttribute("style");
        if (activeImage.current) measurePhoto(activeImage.current);
        if (jump && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            photoAnimation.current = rail.animate([
                { translate: Math.sign(delta) * 18 + "px", opacity: .7 },
                { translate: "0px", opacity: 1 },
            ], { duration: 215, easing: "cubic-bezier(.18,.7,.2,1)" });
        }
        return () => photoAnimation.current?.cancel();
    }, [index, measurePhoto]);

    function move(step: number) {
        if (index + step < 0 || index + step >= images.length) return;
        setView(origin, true);
        onSelect(index + step);
    }

    function zoomAt(point?: Point) {
        if (view.current.scale > 1) {
            setView(origin);
            return;
        }
        const bounds = frame.current?.getBoundingClientRect();
        if (!bounds) return;
        const x = point ? point.x - bounds.left - bounds.width / 2 : 0;
        const y = point ? point.y - bounds.top - bounds.height / 2 : 0;
        setView({ scale: 2, x: -x, y: -y });
    }

    function activate(point?: Point) {
        if (full || view.current.scale > 1) zoomAt(point);
        else onOpen?.();
    }

    function pointerDown(event: PointerEvent<HTMLButtonElement>) {
        touchHandled.current = event.pointerType !== "mouse";
        if (event.pointerType === "mouse" && view.current.scale === 1) {
            moved.current = false;
            return;
        }
        const point = { x: event.clientX, y: event.clientY };
        points.current.set(event.pointerId, point);
        event.currentTarget.setPointerCapture(event.pointerId);
        if (points.current.size === 1) {
            moved.current = false;
            const transform = track.current ? getComputedStyle(track.current).transform : "none";
            const x = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41;
            const shift = x + index * (frame.current?.clientWidth ?? 0);
            drag.current = { start: point, view: view.current, time: performance.now(), shift };
        } else if (points.current.size === 2) {
            const [first, second] = [...points.current.values()];
            pinch.current = { midpoint: center(first, second), span: distance(first, second), view: view.current };
            moved.current = true;
            if (offset.current) position(index);
            offset.current = 0;
        }
    }

    function pointerMove(event: PointerEvent<HTMLButtonElement>) {
        if (!points.current.has(event.pointerId)) return;
        const point = { x: event.clientX, y: event.clientY };
        points.current.set(event.pointerId, point);
        if (points.current.size === 2 && pinch.current) {
            const [first, second] = [...points.current.values()];
            const from = pinch.current;
            const midpoint = center(first, second);
            const bounds = frame.current?.getBoundingClientRect();
            if (!bounds) return;
            const scale = Math.min(3.5, Math.max(1, from.view.scale * distance(first, second) / Math.max(1, from.span)));
            const ratio = scale / from.view.scale;
            const anchorX = from.midpoint.x - bounds.left - bounds.width / 2;
            const anchorY = from.midpoint.y - bounds.top - bounds.height / 2;
            setView({ scale, x: midpoint.x - from.midpoint.x + anchorX - (anchorX - from.view.x) * ratio, y: midpoint.y - from.midpoint.y + anchorY - (anchorY - from.view.y) * ratio }, true);
            return;
        }

        const start = drag.current;
        if (!start || pinch.current) return;
        const dx = point.x - start.start.x;
        const dy = point.y - start.start.y;
        if (Math.hypot(dx, dy) < 6 && !moved.current) return;
        moved.current = true;
        if (start.view.scale > 1) {
            setView({ scale: start.view.scale, x: start.view.x + dx, y: start.view.y + dy }, true);
        } else if (Math.abs(dx) > Math.abs(dy) || offset.current) {
            const atEdge = (index === 0 && dx > 0) || (index === images.length - 1 && dx < 0);
            offset.current = dx * (atEdge ? .24 : 1);
            position(index, start.shift + offset.current, true);
        }
    }

    function pointerEnd(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
        if (!points.current.delete(event.pointerId)) return;
        if (points.current.size) {
            if (pinch.current && points.current.size === 1) {
                const point = points.current.values().next().value;
                if (point && view.current.scale > 1) drag.current = { start: point, view: view.current, time: performance.now(), shift: 0 };
                else drag.current = null;
                pinch.current = null;
            }
            return;
        }

        if (!cancelled && touchHandled.current && !moved.current) {
            activate({ x: event.clientX, y: event.clientY });
        }

        const swipe = offset.current;
        const elapsed = performance.now() - (drag.current?.time ?? performance.now());
        const next = index + (swipe < 0 ? 1 : -1);
        const canAdvance = !cancelled && (Math.abs(swipe) > 48 || (Math.abs(swipe) > 16 && Math.abs(swipe) / Math.max(elapsed, 1) > .45));
        if (canAdvance && next >= 0 && next < images.length) onSelect(next);
        else position(index);
        offset.current = 0;
        drag.current = null;
        pinch.current = null;
    }

    function keyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowRight" ? 1 : -1);
        } else if (event.key === "+" || event.key === "-") {
            event.preventDefault();
            if (event.key === "-") setView(origin);
            else if (view.current.scale === 1) zoomAt();
        }
    }

    return (
        <div className="product-gallery-stage" data-modal={full} onKeyDown={keyDown}>
            <div className="product-gallery-frame" ref={frame} data-full={full} data-zoomed={zoomed}>
                <div className="product-gallery-track" ref={track} style={{ transform: `translate3d(${index * -100}%, 0, 0)` }}>
                    {images.map((photo, i) => (
                        <div className="product-gallery-slide" key={photo} aria-hidden={i !== index}>
                            {Math.abs(i - index) <= 2 && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img ref={i === index ? activeImage : undefined} src={getImageSrc(photo)} alt={`${name} · ${i + 1}. görsel`} decoding="async" loading={!full && i > 0 ? "lazy" : "eager"} draggable={false} onLoad={event => measurePhoto(event.currentTarget)} />
                            )}
                        </div>
                    ))}
                </div>
                <button
                    type="button"
                    className="product-gallery-gesture"
                    aria-label={full ? (zoomed ? "Görseli uzaklaştır" : "Görseli yakınlaştır") : (zoomed ? "Görseli uzaklaştır" : "Fotoğrafı büyüt")}
                    onPointerDown={pointerDown}
                    onPointerMove={pointerMove}
                    onPointerUp={pointerEnd}
                    onPointerCancel={event => pointerEnd(event, true)}
                    onClick={event => {
                        if (event.detail !== 0 && (touchHandled.current || moved.current)) return;
                        activate(event.detail ? { x: event.clientX, y: event.clientY } : undefined);
                    }}
                />
            </div>
            {images.length > 1 && (
                <>
                    <button type="button" className="store-icon-button product-gallery-arrow product-gallery-arrow--prev" aria-label="Önceki fotoğraf" disabled={index === 0} onClick={() => move(-1)}><ChevronLeft size={18} strokeWidth={1.65} /></button>
                    <button type="button" className="store-icon-button product-gallery-arrow product-gallery-arrow--next" aria-label="Sonraki fotoğraf" disabled={index === images.length - 1} onClick={() => move(1)}><ChevronRight size={18} strokeWidth={1.65} /></button>
                    <span className="product-gallery-counter" aria-live="polite" aria-atomic="true">{index + 1} / {images.length}</span>
                </>
            )}
        </div>
    );
}

export default function ProductGallery({ name, images, index, onSelect }: {
    name: string;
    images: string[];
    index: number;
    onSelect: (index: number) => void;
}) {
    const gallery = useRef<HTMLElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const thumbnails = useRef<HTMLDivElement>(null);
    const animation = useRef<Animation | null>(null);
    const [viewerOpen, setViewerOpen] = useState(false);
    const photos = images;
    const updateAspectRatio = useCallback((ratio: number) => {
        dialog.current?.style.setProperty("--viewer-ratio", String(ratio));
    }, []);

    function inlineFrame() {
        return gallery.current?.querySelector<HTMLElement>(":scope > .product-gallery-stage .product-gallery-frame");
    }

    function prepareFrame(panel: HTMLDialogElement) {
        return panel.querySelector<HTMLElement>(".product-gallery-frame");
    }

    function fitTo(from: DOMRect, to: DOMRect) {
        return `translate3d(${from.x - to.x}px, ${from.y - to.y}px, 0) scale(${from.width / to.width}, ${from.height / to.height})`;
    }

    function animateFrame(panel: HTMLDialogElement, frame: HTMLElement, closing: boolean, target: DOMRect) {
        const current = frame.getBoundingClientRect();
        animation.current?.cancel();
        const base = frame.getBoundingClientRect();
        const start = closing ? current : target;
        const end = closing ? target : base;
        panel.dataset.motion = closing ? "closing" : "opening";
        const next = frame.animate([
            { transform: fitTo(start, base) },
            { transform: fitTo(end, base) },
        ], { duration: closing ? 230 : 325, easing: "cubic-bezier(.18,.7,.2,1)", fill: "both" });
        animation.current = next;
        next.onfinish = () => {
            if (animation.current !== next) return;
            if (closing) {
                panel.close();
                setViewerOpen(false);
            }
            delete panel.dataset.motion;
            next.cancel();
            animation.current = null;
        };
    }

    function openViewer() {
        const image = inlineFrame()?.querySelector<HTMLImageElement>('[aria-hidden="false"] img');
        if (image?.naturalHeight) updateAspectRatio(image.naturalWidth / image.naturalHeight);
        setViewerOpen(true);
    }

    function closeViewer() {
        const panel = dialog.current;
        if (!panel?.open || panel.dataset.motion === "closing") return;
        const frame = prepareFrame(panel);
        const target = inlineFrame()?.getBoundingClientRect();
        if (frame && target?.width && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            animateFrame(panel, frame, true, target);
        } else {
            panel.close();
            setViewerOpen(false);
        }
    }

    function resumeViewer() {
        const panel = dialog.current;
        if (!panel || !animation.current) return;
        const frame = prepareFrame(panel);
        if (panel.dataset.motion === "closing" && frame) {
            animateFrame(panel, frame, false, frame.getBoundingClientRect());
        } else {
            animation.current.finish();
        }
    }

    useLayoutEffect(() => {
        const panel = dialog.current;
        if (!viewerOpen || !panel || panel.open) return;
        panel.showModal();
        const frame = prepareFrame(panel);
        const target = inlineFrame()?.getBoundingClientRect();
        if (frame && target?.width && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            animateFrame(panel, frame, false, target);
        }
        return () => animation.current?.cancel();
    }, [viewerOpen]);

    useLayoutEffect(() => {
        const strip = thumbnails.current;
        const selected = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
        if (!strip || !selected) return;

        const vertical = window.matchMedia("(min-width: 900px)").matches;
        const start = vertical ? selected.offsetTop : selected.offsetLeft;
        const size = vertical ? selected.offsetHeight : selected.offsetWidth;
        const current = vertical ? strip.scrollTop : strip.scrollLeft;
        const available = vertical ? strip.clientHeight : strip.clientWidth;
        const end = start + size;
        if (start < current || end > current + available + 1) {
            const target = start < current ? start : end - available;
            strip.scrollTo(vertical ? { top: target, behavior: "instant" } : { left: target, behavior: "instant" });
        }
    }, [index]);

    if (!photos.length) return <div className="product-gallery-frame"><Diamond className="editorial-placeholder" size={36} strokeWidth={1} /></div>;

    return (
        <section ref={gallery} className="product-gallery" aria-label={name + " ürün galerisi"}>
            <GalleryStage name={name} images={photos} index={index} onSelect={onSelect} onMeasure={updateAspectRatio} onOpen={openViewer} />
            {photos.length > 1 && (
                <div ref={thumbnails} className="product-gallery-thumbs" role="group" aria-label="Küçük ürün fotoğrafları">
                    {photos.map((photo, i) => (
                        <button type="button" key={photo} onClick={() => onSelect(i)} aria-label={`${i + 1}. görseli göster`} aria-pressed={i === index}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={getImageSrc(photo)} alt="" loading="lazy" decoding="async" />
                        </button>
                    ))}
                </div>
            )}

            <dialog ref={dialog} className="product-gallery-dialog" onPointerDownCapture={event => {
                if ((event.target as Element).closest(".product-gallery-stage")) resumeViewer();
            }} aria-label={name + " fotoğrafları"} onClick={event => {
                if (event.target === event.currentTarget) closeViewer();
            }} onCancel={event => { event.preventDefault(); closeViewer(); }} onKeyDown={event => {
                if (["ArrowLeft", "ArrowRight", "+", "-"].includes(event.key)) resumeViewer();
                if ((event.target as Element).closest(".product-gallery-stage")) return;
                if (event.key === "ArrowLeft" && index > 0) onSelect(index - 1);
                if (event.key === "ArrowRight" && index + 1 < photos.length) onSelect(index + 1);
            }}>
                {viewerOpen && (
                    <>
                        <button autoFocus type="button" className="store-icon-button product-gallery-close" aria-label="Galeriyi kapat" onClick={closeViewer}><X size={16} strokeWidth={1.65} /></button>
                        <GalleryStage name={name} images={photos} index={index} onSelect={onSelect} onMeasure={updateAspectRatio} full />
                    </>
                )}
            </dialog>
        </section>
    );
}
