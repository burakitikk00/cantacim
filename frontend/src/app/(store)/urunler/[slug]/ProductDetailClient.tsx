"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Bell, CircleAlert, Check, ChevronRight, Plus, ShoppingBag, Star, X } from "lucide-react";
import ProductGallery from "@/components/store/ProductGallery";
import { formatPrice } from "@/lib/utils";
import { getImageSrc } from "@/lib/image-helpers";
import FavoriteButton from "@/components/store/FavoriteButton";
import { useCartStore } from "@/store/cart";
import { addToCart, subscribeStockNotification, submitReview } from "./actions";

interface ProductVariant {
    id: string;
    sku: string;
    price: string;
    stock: number;
    image: string | null;
    attributes: {
        attribute: { name: string; hasColor?: boolean };
        attributeValue: { value: string; slug: string; colorCode?: string | null };
    }[];
}

interface Product {
    id: string;
    name: string;
    description: string | null;
    basePrice: string;
    images: string[];
    categoryId: string;
    category: { name: string; slug: string };
    variants: ProductVariant[];
}

interface Review {
    id: string;
    rating: number;
    comment: string | null;
    createdAt: string;
    userName: string;
}

interface RecommendedProduct {
    id: string;
    name: string;
    slug: string;
    basePrice: string;
    images: string[];
    category: { name: string; slug: string };
    discountedPrice: string | null;
    discountText: string | null;
}

interface DiscountInfo {
    type: string;
    value: number;
    text: string;
}

interface ProductDetailClientProps {
    product: Product;
    discount: DiscountInfo | null;
    reviews: Review[];
    avgRating: number;
    reviewCount: number;
    recommendedProducts: RecommendedProduct[];
    canReview: boolean;
    reviewableOrderId: string | null;
}

function ratingLabel(rating: number) {
    return "5 üzerinden " + rating.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

function RatingStar({ size, fill }: { size: number; fill: number }) {
    if (fill === 100) {
        return <Star size={size} fill="currentColor" stroke="none" className="text-[#e69a00]" aria-hidden="true" />;
    }

    const emptyStar = <Star size={size} strokeWidth={1.45} className="text-[#777671]" aria-hidden="true" />;
    if (fill === 0) return emptyStar;

    return (
        <span className="relative inline-flex">
            {emptyStar}
            <Star size={size} fill="currentColor" stroke="none" className="absolute inset-0 text-[#e69a00]" aria-hidden="true"
                style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }} />
        </span>
    );
}

function RatingStars({ rating, size = 16 }: { rating: number; size?: number }) {
    return (
        <span className="inline-flex items-center gap-px align-middle" role="img" aria-label={ratingLabel(rating)}>
            {[0, 1, 2, 3, 4].map(index => (
                <RatingStar key={index} size={size} fill={Math.min(1, Math.max(0, rating - index)) * 100} />
            ))}
        </span>
    );
}

export default function ProductDetailClient({
    product,
    discount,
    reviews,
    avgRating,
    reviewCount,
    recommendedProducts,
    canReview,
    reviewableOrderId,
}: ProductDetailClientProps) {
    const [selectedImgIndex, setSelectedImgIndex] = useState(0);
    const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
    const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
    const [alertMessage, setAlertMessage] = useState<string | null>(null);
    const [alertType, setAlertType] = useState<'success' | 'error'>('error');
    const [notifyRequested, setNotifyRequested] = useState(false);
    const [isAddingToCart, setIsAddingToCart] = useState(false);
    const [actionsVisible, setActionsVisible] = useState(true);
    const [variantPrompt, setVariantPrompt] = useState<{ attribute: string; value?: string; highlighted: boolean } | null>(null);
    const variantCueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const buyBarRef = useRef<HTMLDivElement>(null);
    const actionsRef = useRef<HTMLDivElement>(null);
    const optionsRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => setActionsVisible(entry.intersectionRatio >= .9), { threshold: .9 });
        const node = actionsRef.current;
        if (node) observer.observe(node);
        return () => observer.disconnect();
    }, []);

    // Review form
    const [reviewRating, setReviewRating] = useState(0);
    const [reviewComment, setReviewComment] = useState("");
    const [reviewSubmitted, setReviewSubmitted] = useState(false);
    const [reviewHover, setReviewHover] = useState(0);

    const cartStore = useCartStore();

    // Check localStorage for stock notification
    useEffect(() => {
        const notified = localStorage.getItem(`stock-notify-${product.id}`);
        if (notified) setNotifyRequested(true);
    }, [product.id]);

    useEffect(() => () => {
        if (variantCueTimer.current) clearTimeout(variantCueTimer.current);
    }, []);

    // Auto-hide alert
    useEffect(() => {
        if (alertMessage) {
            const timer = setTimeout(() => setAlertMessage(null), 4000);
            return () => clearTimeout(timer);
        }
    }, [alertMessage]);

    const hasVariations = product.variants.length > 0 && product.variants.some(v => v.attributes.length > 0);

    const allAttributes = product.variants.reduce((acc, variant) => {
        variant.attributes.forEach((attr) => {
            const attrName = attr.attribute.name;
            if (!acc[attrName]) {
                acc[attrName] = [];
            }
            if (!acc[attrName].find((v) => v.slug === attr.attributeValue.slug)) {
                acc[attrName].push(attr.attributeValue);
            }
        });
        return acc;
    }, {} as Record<string, ProductVariant["attributes"][number]["attributeValue"][]>);

    function matchingOptions(attrName: string, valueSlug: string) {
        return product.variants.filter(variant => {
            if (!variant.attributes.some(({ attribute, attributeValue }) => attribute.name === attrName && attributeValue.slug === valueSlug)) return false;
            return Object.entries(selectedAttributes).every(([key, value]) => key === attrName
                || variant.attributes.some(({ attribute, attributeValue }) => attribute.name === key && attributeValue.slug === value));
        });
    }

    function handleAttributeSelect(attrName: string, valueSlug: string) {
        const variant = matchingOptions(attrName, valueSlug).find(option => option.stock > 0);
        if (!variant) return;

        if (variantPrompt?.attribute === attrName) {
            if (variantCueTimer.current) clearTimeout(variantCueTimer.current);
            setVariantPrompt(null);
        }

        const next = { ...selectedAttributes, [attrName]: valueSlug };
        setSelectedAttributes(next);
        setSelectedVariant(variant);
        if (variant.image) {
            const photoIndex = displayImages.indexOf(variant.image);
            if (photoIndex >= 0) setSelectedImgIndex(photoIndex);
        }
    }

    // Determine current display values
    const currentPrice = selectedVariant ? selectedVariant.price : product.basePrice;

    // Calculate discounted price
    let discountedPrice: number | null = null;
    if (discount) {
        if (discount.type === "PERCENTAGE") {
            discountedPrice = Number(currentPrice) * (1 - discount.value / 100);
        } else if (discount.type === "FIXED") {
            discountedPrice = Math.max(0, Number(currentPrice) - discount.value);
        }
    }

    // Combine product images and unique variant images
    const variantImages = product.variants.map(v => v.image).filter((img): img is string => !!img && !product.images.includes(img));
    const uniqueVariantImages = Array.from(new Set(variantImages));
    const displayImages = [...new Set([...product.images, ...uniqueVariantImages])].filter(image => getImageSrc(image) !== "/placeholder.jpg");

    const isOutOfStock = selectedVariant ? selectedVariant.stock === 0 : false;
    const allVariantsOutOfStock = product.variants.length > 0 && product.variants.every(v => v.stock === 0);

    const variantReady = !hasVariations || (selectedVariant !== null && Object.keys(selectedAttributes).length === Object.keys(allAttributes).length);

    const handleAddToCart = async () => {
        if (!variantReady || isAddingToCart || isOutOfStock || allVariantsOutOfStock) return;

        setIsAddingToCart(true);
        try {
            // Use zustand for local state
            if (selectedVariant) {
                const variantLabel = selectedVariant.attributes.map(a => a.attributeValue.value).join(" / ");
                cartStore.addItem({
                    variantId: selectedVariant.id,
                    productId: product.id,
                    categoryId: product.categoryId,
                    productName: product.name,
                    variantLabel,
                    price: discountedPrice || Number(selectedVariant.price),
                    originalPrice: Number(selectedVariant.price),
                    isDiscounted: !!discountedPrice,
                    image: selectedVariant.image || product.images[0],
                    sku: selectedVariant.sku,
                });
            } else if (product.variants.length === 1) {
                // Single variant, no attributes
                const v = product.variants[0];
                cartStore.addItem({
                    variantId: v.id,
                    productId: product.id,
                    categoryId: product.categoryId,
                    productName: product.name,
                    variantLabel: "",
                    price: discountedPrice || Number(v.price),
                    originalPrice: Number(v.price),
                    isDiscounted: !!discountedPrice,
                    image: v.image || product.images[0],
                    sku: v.sku,
                });
            }

            // Also sync to DB
            const variantId = selectedVariant?.id || product.variants[0]?.id;
            if (variantId) {
                await addToCart(variantId);
            }

            setAlertType('success');
            setAlertMessage("Ürün sepete eklendi.");
        } catch {
            setAlertType('error');
            setAlertMessage("Sepete eklenirken bir hata oluştu.");
        } finally {
            setIsAddingToCart(false);
        }
    };

    const displayPrice = discountedPrice ?? Number(currentPrice);
    const unavailable = isOutOfStock || allVariantsOutOfStock;
    const purchaseLabel = isAddingToCart ? "Ekleniyor…" : alertType === "success" && alertMessage ? "Sepete eklendi" : "Sepete Ekle";

    function handlePurchase() {
        if (variantReady) {
            void handleAddToCart();
            return;
        }

        const attribute = Object.keys(allAttributes).find(name => !selectedAttributes[name]);
        if (!attribute) return;
        const group = Array.from(optionsRef.current?.querySelectorAll("fieldset") ?? [])
            .find(fieldset => fieldset.dataset.attribute === attribute);
        const firstOption = group?.querySelector<HTMLButtonElement>("button:not(:disabled)");
        const value = allAttributes[attribute].find(option =>
            matchingOptions(attribute, option.slug).some(variant => variant.stock > 0)
        )?.slug;

        if (variantCueTimer.current) clearTimeout(variantCueTimer.current);
        setVariantPrompt({ attribute, value, highlighted: true });
        variantCueTimer.current = setTimeout(() => {
            setVariantPrompt(prompt => prompt ? { ...prompt, highlighted: false } : null);
            variantCueTimer.current = null;
        }, 2000);

        const viewportTop = 90;
        const barHeight = buyBarRef.current?.dataset.visible === "true" ? buyBarRef.current.offsetHeight : 0;
        const viewportBottom = window.innerHeight - barHeight - 12;
        const groupBounds = group?.getBoundingClientRect();
        const showWholeGroup = groupBounds && groupBounds.height + 28 < viewportBottom - viewportTop;
        const bounds = showWholeGroup ? groupBounds : firstOption?.getBoundingClientRect();
        if (bounds) {
            const bottom = bounds.bottom + (showWholeGroup ? 28 : 0);
            const delta = bounds.top < viewportTop ? bounds.top - viewportTop : Math.max(0, bottom - viewportBottom);
            if (delta) window.scrollBy({ top: delta, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
        firstOption?.focus({ preventScroll: true });
    }

    const selectedVariantLabel = variantReady
        ? selectedVariant?.attributes.map(({ attributeValue }) => attributeValue.value).join(" / ")
        : "Varyasyon seçin";

    const handleNotifyMe = async () => {
        if (notifyRequested) return;
        const variantId = selectedVariant?.id || product.variants[0]?.id;
        if (!variantId) return;

        const result = await subscribeStockNotification(variantId);
        if (result.success) {
            setNotifyRequested(true);
            localStorage.setItem(`stock-notify-${product.id}`, "true");
        } else {
            setAlertType('error');
            setAlertMessage(result.error || "Bir hata oluştu.");
        }
    };

    const handleSubmitReview = async () => {
        if (!reviewableOrderId || reviewRating === 0) return;

        const result = await submitReview({
            productId: product.id,
            orderId: reviewableOrderId,
            rating: reviewRating,
            comment: reviewComment,
        });

        if (result.success) {
            setReviewSubmitted(true);
        } else {
            setAlertType('error');
            setAlertMessage(result.error || "Yorum gönderilemedi.");
        }
    };

    return (
        <main className="product-detail-page w-full min-w-0 mx-auto relative">
            <div role="status" className="sr-only">{alertMessage}</div>
            {alertMessage && alertType === "error" && (
                <div className="pdp-alert">
                    <p>{alertMessage}</p>
                    <button type="button" aria-label="Bildirimi kapat" onClick={() => setAlertMessage(null)}><X size={18} /></button>
                </div>
            )}

            <nav aria-label="Sayfa konumu" className="pdp-breadcrumb">
                <Link href="/">Ana sayfa</Link>
                <ChevronRight aria-hidden="true" size={13} />
                <Link href={`/urunler?cat=${product.category.slug}`}>{product.category.name}</Link>
                <ChevronRight aria-hidden="true" size={13} />
                <span aria-current="page">{product.name}</span>
            </nav>

            <div className="product-detail-layout">
                <div className="product-detail-gallery">
                    <ProductGallery name={product.name} images={displayImages} index={selectedImgIndex} onSelect={setSelectedImgIndex} />
                    <div className="pdp-favorite-mobile">
                        <FavoriteButton productId={product.id} variant="detail" />
                    </div>
                </div>
                <div className="product-detail-heading">
                    <h1>{product.name}</h1>
                    <div className="pdp-meta">
                        <a href="#reviews" className="pdp-rating" aria-label={reviewCount ? `${ratingLabel(avgRating)}, ${reviewCount} değerlendirme` : "Henüz değerlendirme yok"}>
                            <span aria-hidden="true"><RatingStars rating={reviewCount ? avgRating : 0} /></span>
                            <span>{reviewCount ? `${reviewCount} değerlendirme` : "Henüz değerlendirme yok"}</span>
                        </a>
                        <span className="pdp-stock" data-stock={!unavailable}>{unavailable ? "Tükendi" : "Stokta"}</span>
                    </div>
                </div>
                <div className="product-detail-options">
                    {hasVariations && (
                        <div ref={optionsRef} className="pdp-variants">
                            {Object.entries(allAttributes).map(([attrName, values]) => {
                                const selected = values.find(val => val.slug === selectedAttributes[attrName]);
                                const prompt = variantPrompt?.attribute === attrName ? variantPrompt : null;
                                return (
                                    <fieldset key={attrName} className="pdp-option" data-attribute={attrName} aria-describedby={prompt ? "pdp-variant-warning" : undefined}>
                                        <legend>{attrName} <span aria-hidden="true">/</span> <strong aria-live="polite">{selected?.value ?? "Seçiniz"}</strong></legend>
                                        <div className="pdp-option-row">
                                            {values.map(val => {
                                                const available = matchingOptions(attrName, val.slug).some(variant => variant.stock > 0);
                                                return (
                                                    <button key={val.slug} type="button" className="pdp-variant" aria-pressed={selected?.slug === val.slug}
                                                        data-variant-cue={Boolean(prompt?.highlighted && prompt.value === val.slug)}
                                                        disabled={!available} onClick={() => handleAttributeSelect(attrName, val.slug)}>
                                                        {val.value}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        {prompt && <p id="pdp-variant-warning" role="alert" className="pdp-variant-warning"><CircleAlert size={15} aria-hidden="true" /> Sepete eklemek için varyasyon seçin.</p>}
                                    </fieldset>
                                );
                            })}
                        </div>
                    )}

                    <div ref={actionsRef} className="pdp-purchase-summary">
                        <div className="pdp-price" aria-live="polite" aria-atomic="true">
                            <strong>{formatPrice(displayPrice)}</strong>
                            {discountedPrice !== null && <del>{formatPrice(Number(currentPrice))}</del>}
                            {discount && <span className="pdp-discount">{discount.text}</span>}
                        </div>
                        <div className="pdp-purchase">
                            {unavailable ? (
                                <button type="button" className="pdp-purchase-button" onClick={handleNotifyMe} disabled={notifyRequested}>
                                    <Bell size={18} aria-hidden="true" /> {notifyRequested ? "Bildirim kaydınız alındı" : "Gelince haber ver"}
                                </button>
                            ) : (
                                <button type="button" className="pdp-purchase-button" onClick={handlePurchase} disabled={isAddingToCart}>
                                    {alertType === "success" && alertMessage ? <Check size={18} aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
                                    {purchaseLabel}
                                </button>
                            )}
                            <div className="pdp-favorite-desktop">
                                <FavoriteButton productId={product.id} variant="detail" />
                            </div>
                        </div>
                    </div>

                    <div ref={buyBarRef} className="product-buy-bar" data-visible={!actionsVisible && !unavailable}
                        data-needs-selection={Boolean(variantPrompt)} inert={actionsVisible || unavailable}>
                        <div className="pdp-buy-bar-summary">
                            <strong>{formatPrice(displayPrice)}</strong>
                            {selectedVariantLabel && <span>{selectedVariantLabel}</span>}
                        </div>
                        <button type="button" className="pdp-purchase-button" onClick={handlePurchase} disabled={isAddingToCart}>
                            {alertType === "success" && alertMessage ? <Check size={18} aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
                            {purchaseLabel}
                        </button>
                    </div>

                    <div className="pdp-information">
                        <details name="product-information">
                            <summary>Ürün özellikleri <Plus size={17} aria-hidden="true" /></summary>
                            <div dangerouslySetInnerHTML={{ __html: product.description || "Açıklama bulunmuyor." }} />
                        </details>
                        <details name="product-information">
                            <summary>Materyal ve bakım <Plus size={17} aria-hidden="true" /></summary>
                            <div>Profesyonel deri temizliği önerilir. Doğrudan güneş ışığına ve neme maruz bırakmayınız.</div>
                        </details>
                        <details name="product-information">
                            <summary>Teslimat ve iade <Plus size={17} aria-hidden="true" /></summary>
                            <div>5.000₺ üzeri siparişlerde ücretsiz kargo. 14 gün içinde koşulsuz iade hakkı.</div>
                        </details>
                    </div>
                </div>
            </div>

            {/* Reviews Section */}
            <section id="reviews" className="mt-24 pt-16 border-t border-gray-100">
                <div className="max-w-5xl mx-auto">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-10">
                        <h3 className="text-2xl font-bold tracking-tight">Değerlendirmeler</h3>
                        {reviewCount > 0 && (
                            <div className="flex items-center gap-2">
                                <RatingStars rating={avgRating} size={16} />
                                <span className="text-sm text-gray-500">({reviewCount})</span>
                            </div>
                        )}
                    </div>

                    {/* Review Form */}
                    {canReview && !reviewSubmitted && (
                        <div className="mb-12 p-6 bg-gray-50 rounded-xl border border-gray-100">
                            <h4 className="text-sm font-bold uppercase tracking-widest mb-4">Değerlendirmenizi Yazın</h4>
                            <div className="flex gap-1 mb-4">
                                {[1, 2, 3, 4, 5].map(star => (
                                    <button
                                        key={star}
                                        type="button"
                                        aria-label={star + " yıldız"}
                                        aria-pressed={reviewRating === star}
                                        onMouseEnter={() => setReviewHover(star)}
                                        onMouseLeave={() => setReviewHover(0)}
                                        onClick={() => setReviewRating(star)}
                                        className="transition-transform hover:scale-110"
                                    >
                                        <RatingStar size={23} fill={(reviewHover || reviewRating) >= star ? 100 : 0} />
                                    </button>
                                ))}
                            </div>
                            <textarea
                                value={reviewComment}
                                onChange={e => setReviewComment(e.target.value)}
                                placeholder="Yorumunuzu yazın (isteğe bağlı)..."
                                rows={3}
                                className="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm focus:border-primary focus:ring-0 outline-none resize-none mb-4"
                            />
                            <button
                                onClick={handleSubmitReview}
                                disabled={reviewRating === 0}
                                className="bg-primary text-white px-8 py-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-black transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Değerlendirmeyi Gönder
                            </button>
                        </div>
                    )}

                    {reviewSubmitted && (
                        <div className="mb-12 p-6 bg-green-50 rounded-xl border border-green-100 text-center">
                            <span className="material-symbols-outlined text-green-600 text-3xl mb-2">check_circle</span>
                            <p className="text-sm font-medium text-green-700">Değerlendirmeniz başarıyla gönderildi! Onaylandıktan sonra yayınlanacaktır.</p>
                        </div>
                    )}

                    {/* Reviews List */}
                    {reviews.length > 0 ? (
                        <div className="space-y-6">
                            {reviews.map(review => (
                                <div key={review.id} className="p-6 bg-white rounded-xl border border-gray-100 shadow-sm">
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 bg-primary/10 text-primary rounded-full flex items-center justify-center text-xs font-bold">
                                                {review.userName.charAt(0).toUpperCase()}
                                            </div>
                                            <span className="text-sm font-medium text-gray-600">{review.userName}</span>
                                        </div>
                                        <span className="text-xs text-gray-400">{new Date(review.createdAt).toLocaleDateString("tr-TR")}</span>
                                    </div>
                                    <RatingStars rating={review.rating} />
                                    {review.comment && (
                                        <p className="mt-3 text-sm text-gray-600 leading-relaxed">{review.comment}</p>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-gray-400">Henüz onaylanmış bir değerlendirme bulunmuyor.</p>
                    )}
                </div>
            </section>

            {/* Stilini Tamamla Section */}
            {recommendedProducts.length > 0 && (
                <section className="mt-32 pt-20 border-t border-gray-100">
                    <div className="flex justify-between items-end mb-12">
                        <div className="space-y-2">
                            <h3 className="text-2xl font-bold tracking-tight">Stilini Tamamla</h3>
                            <p className="text-sm text-gray-500">Tarzınızı tamamlayacak özenle seçilmiş parçalar.</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-8">
                        {recommendedProducts.map((r) => (
                            <Link key={r.id} href={`/urunler/${r.slug}`} className="group relative flex flex-col overflow-hidden rounded-lg md:rounded-xl bg-white shadow-sm ring-1 ring-primary/5 transition-all hover:shadow-md">
                                <div className="relative aspect-[4/5] overflow-hidden bg-primary/5">
                                    <img
                                        alt={r.name}
                                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                        src={getImageSrc(r.images[0] || null)}
                                    />
                                    <FavoriteButton productId={r.id} variant="overlay" />
                                </div>
                                <div className="flex flex-1 flex-col p-2.5 md:p-4">
                                    <div className="mb-1 md:mb-2">
                                        <p className="text-[8px] md:text-[10px] font-bold uppercase tracking-wider md:tracking-widest text-gray-400">{r.category.name}</p>
                                        <h4 className="text-[11px] md:text-sm font-semibold line-clamp-1">{r.name}</h4>
                                    </div>
                                    <div className="mt-auto flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-primary/5 pt-2.5 md:pt-4 gap-1 sm:gap-0">
                                        <div className="flex items-center gap-1.5 md:gap-2">
                                            <span className="text-xs md:text-base font-bold text-gray-900">
                                                {r.discountedPrice ? formatPrice(Number(r.discountedPrice)) : formatPrice(Number(r.basePrice))}
                                            </span>
                                            {r.discountedPrice && (
                                                <span className="text-[9px] md:text-xs text-gray-400 line-through">{formatPrice(Number(r.basePrice))}</span>
                                            )}
                                        </div>
                                        {r.discountText && (
                                            <span className="text-[8px] md:text-[10px] font-bold text-red-600 uppercase tracking-tighter bg-red-50 px-1.5 py-0.5 md:px-2 md:py-1 rounded">
                                                {r.discountText}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </section>
            )}

            {/* Alert animation CSS */}
            <style jsx>{`
                @keyframes slideInRight {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                .animate-slide-in-right {
                    animation: slideInRight 0.3s ease-out;
                }
            `}</style>
        </main>
    );
}
