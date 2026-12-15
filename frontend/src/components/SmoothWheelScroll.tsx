"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const wheelSensitivity = 0.32;
const maxWheelStep = 34;
const pixelsPerWheelLine = 32;
const maxPendingDistance = maxWheelStep * 3;
const scrollTimeConstant = 84;

export default function SmoothWheelScroll() {
    const pathname = usePathname();
    const stopScroll = useRef<(() => void) | null>(null);

    useEffect(() => { stopScroll.current?.(); }, [pathname]);

    useEffect(() => {
        const finePointer = window.matchMedia("(any-pointer: fine)");
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const page = document.scrollingElement;
        if (!page) return;

        const scroller = page;
        let frame = 0;
        let position = 0;
        let target = 0;
        let lastScroll = 0;
        let lastTime = 0;
        let direction = 0;

        function stop() {
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
        }

        stopScroll.current = stop;

        function step(time: number) {
            // Leave scroll restoration, focus changes and scrollbar drags in control.
            if (Math.abs(scroller.scrollTop - lastScroll) > 1) {
                stop();
                return;
            }

            const elapsed = Math.max(1, Math.min(time - lastTime, 32));
            const remaining = target - position;
            lastTime = time;

            if (Math.abs(remaining) < 1) {
                scroller.scrollTop = target;
                frame = 0;
                return;
            }

            position += remaining * (1 - Math.exp(-elapsed / scrollTimeConstant));
            scroller.scrollTop = position;
            lastScroll = scroller.scrollTop;
            frame = requestAnimationFrame(step);
        }

        function usesNativeScroll(event: WheelEvent) {
            return event.composedPath().some(node => {
                if (!(node instanceof HTMLElement) || node === scroller || node === document.body) return false;
                if (node.matches("dialog, .product-gallery-thumbs, select, textarea, [contenteditable=true]")) return true;
                return node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY);
            });
        }

        function onWheel(event: WheelEvent) {
            if (event.defaultPrevented || !event.cancelable || !event.deltaY
                || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
                || Math.abs(event.deltaX) > Math.abs(event.deltaY)
                || usesNativeScroll(event)) {
                stop();
                return;
            }

            const current = scroller.scrollTop;
            const unit = event.deltaMode === 1 ? pixelsPerWheelLine : event.deltaMode === 2 ? scroller.clientHeight : 1;
            const input = event.deltaY * unit;
            const delta = Math.sign(input) * Math.min(Math.abs(input) * wheelSensitivity, maxWheelStep);
            const nextDirection = Math.sign(delta);
            const max = scroller.scrollHeight - scroller.clientHeight;
            const moving = Boolean(frame) && Math.abs(current - lastScroll) <= 1;
            const base = moving && direction === nextDirection ? target : current;
            const next = Math.min(max, Math.max(0, base + delta));
            target = Math.min(current + maxPendingDistance, Math.max(current - maxPendingDistance, next));

            if (Math.abs(target - current) < 1) {
                stop();
                return;
            }

            event.preventDefault();
            if (reducedMotion.matches) {
                stop();
                scroller.scrollTop = target;
                return;
            }

            if (!moving || direction !== nextDirection) {
                stop();
                position = current;
                lastScroll = current;
            }
            direction = nextDirection;
            if (!frame) {
                lastTime = performance.now();
                frame = requestAnimationFrame(step);
            }
        }

        function updatePreference() {
            stop();
            window.removeEventListener("wheel", onWheel);
            if (finePointer.matches) {
                window.addEventListener("wheel", onWheel, { passive: false });
            }
        }

        updatePreference();
        finePointer.addEventListener("change", updatePreference);
        reducedMotion.addEventListener("change", stop);
        window.addEventListener("pointerdown", stop, { passive: true, capture: true });
        window.addEventListener("keydown", stop, true);

        return () => {
            stop();
            stopScroll.current = null;
            finePointer.removeEventListener("change", updatePreference);
            reducedMotion.removeEventListener("change", stop);
            window.removeEventListener("wheel", onWheel);
            window.removeEventListener("pointerdown", stop, true);
            window.removeEventListener("keydown", stop, true);
        };
    }, []);

    return null;
}
