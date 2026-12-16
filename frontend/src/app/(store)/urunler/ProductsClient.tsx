"use client";

import { Fragment, useState, useEffect, useRef, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, ChevronLeft, ChevronRight, SearchX, SlidersHorizontal, X } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { getImageSrc } from "@/lib/image-helpers";
import FavoriteButton from "@/components/store/FavoriteButton";
import ImageWithPlaceholder from "@/components/store/ImageWithPlaceholder";

interface Product {
    id: string;
    name: string;
    slug: string;
    basePrice: string; // Serialized Decimal
    images: string[];
    category: { name: string; slug: string };
    variants: { image: string | null }[];
    discountText?: string;
    discountedPrice?: string; // Add this
}

interface Category {
    id: string;
    name: string;
    slug: string;
}

interface AttributeValue {
    id: string;
    value: string;
    slug: string;
}

interface Attribute {
    id: string;
    name: string;
    slug: string;
    values: AttributeValue[];
}

interface ProductsClientProps {
    products: Product[];
    categories: Category[];
    attributes: Attribute[];
    totalItems: number;
    currentPage: number;
    totalPages: number;
}

const SORT_OPTIONS = [
    { label: "Önerilenler", value: "recommended" },
    { label: "En Yeniler", value: "newest" },
    { label: "Fiyat: Artan", value: "price_asc" },
    { label: "Fiyat: Azalan", value: "price_desc" },
    { label: "İndirim Oranı", value: "discount_desc" },
];

function getPageLinks(current: number, total: number) {
    const middle = Math.min(Math.max(current, 3), total - 2);
    const pages = total <= 7
        ? Array.from({ length: total }, (_, index) => index + 1)
        : [1, middle - 1, middle, middle + 1, total];

    return pages.map((page, index) => ({ page, gap: index > 0 && page - pages[index - 1] > 1 }));
}

export default function ProductsClient({
    products,
    categories,
    attributes,
    totalItems,
    currentPage,
    totalPages,
}: ProductsClientProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const query = searchParams.toString();
    const currentHref = query ? `/urunler?${query}` : "/urunler";
    const [pending, startTransition] = useTransition();
    const [request, setRequest] = useState<{ href: string; page?: number } | null>(null);
    const [showPending, setShowPending] = useState(false);
    const titleRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        if (!pending || !request) return;
        const timer = window.setTimeout(() => setShowPending(true), 180);
        return () => window.clearTimeout(timer);
    }, [pending, request]);

    useEffect(() => {
        if (pending || !request) return;
        if (request.page !== undefined && request.href === currentHref) {
            titleRef.current?.scrollIntoView({ block: "start" });
            titleRef.current?.focus({ preventScroll: true });
        }
        setRequest(null);
        setShowPending(false);
    }, [currentHref, pending, request]);

    // Sidebar State
    const filterPanel = useRef<HTMLDialogElement>(null);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isSortOpen, setIsSortOpen] = useState(false);

    // Initial Values
    const initialMinPrice = searchParams.get("minPrice") || "";
    const initialMaxPrice = searchParams.get("maxPrice") || "";
    const sort = searchParams.get("sort") || "recommended";
    const qParam = searchParams.get("q") || "";
    const appliedCats = searchParams.getAll("cat");

    // Local Filter State
    const [selectedCats, setSelectedCats] = useState<string[]>([]);
    const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string[]>>({});
    const [minPrice, setMinPrice] = useState(initialMinPrice);
    const [maxPrice, setMaxPrice] = useState(initialMaxPrice);

    // Accordion State for Filters
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
        categories: true,
        price: false, // by default closed
    });

    const toggleSection = (section: string) => {
        setOpenSections(prev => ({
            ...prev,
            [section]: prev[section] === undefined ? true : !prev[section]
        }));
    };

    // Sync state with URL change
    useEffect(() => {
        // Cats
        const cats = searchParams.getAll("cat");
        setSelectedCats(cats);

        // Attributes
        const newAttrs: Record<string, string[]> = {};
        attributes.forEach(attr => {
            const values = searchParams.getAll(attr.slug);
            if (values.length > 0) {
                newAttrs[attr.slug] = values;
            }
        });
        setSelectedAttributes(newAttrs);

        setMinPrice(searchParams.get("minPrice") || "");
        setMaxPrice(searchParams.get("maxPrice") || "");
    }, [searchParams, attributes]);

    const navigate = (params: URLSearchParams, page?: number) => {
        const href = params.size ? `/urunler?${params}` : "/urunler";
        if (href === currentHref || (pending && request?.href === href)) return;
        setShowPending(false);
        setRequest({ href, page });
        startTransition(() => router.push(href, { scroll: false }));
    };

    const pageParams = (page: number) => {
        const params = new URLSearchParams(query);
        if (page === 1) params.delete("page");
        else params.set("page", String(page));
        return params;
    };

    const filterParams = () => {
        const params = pageParams(1);
        for (const key of ["cat", "minPrice", "maxPrice", ...attributes.map(attribute => attribute.slug)]) params.delete(key);
        return params;
    };

    const applyFilters = () => {
        const params = filterParams();
        selectedCats.forEach(category => params.append("cat", category));
        if (minPrice) params.set("minPrice", minPrice);
        if (maxPrice) params.set("maxPrice", maxPrice);
        for (const [slug, values] of Object.entries(selectedAttributes)) {
            values.forEach(value => params.append(slug, value));
        }
        navigate(params);
        filterPanel.current?.close();
    };

    const clearFilters = () => {
        setSelectedCats([]);
        setSelectedAttributes({});
        setMinPrice("");
        setMaxPrice("");
        navigate(filterParams());
    };

    const toggleCategory = (slug: string) => {
        setSelectedCats(prev =>
            prev.includes(slug) ? prev.filter(c => c !== slug) : [...prev, slug]
        );
    };

    const toggleAttribute = (attrSlug: string, valueSlug: string) => {
        setSelectedAttributes(prev => {
            const current = prev[attrSlug] || [];
            const updated = current.includes(valueSlug)
                ? current.filter(v => v !== valueSlug)
                : [...current, valueSlug];

            // cleanup if empty
            if (updated.length === 0) {
                const { [attrSlug]: _, ...rest } = prev;
                return rest;
            }
            return { ...prev, [attrSlug]: updated };
        });
    };

    const handleSortChange = (value: string) => {
        setIsSortOpen(false);
        if (value === sort) return;
        const params = pageParams(1);
        params.set("sort", value);
        navigate(params);
    };

    // Derived Title
    const getPageTitle = () => {
        if (qParam) return `"${qParam}" İçin Sonuçlar`;
        if (appliedCats.length === 0) return "Tüm Ürünler";
        const names = categories
            .filter(c => appliedCats.includes(c.slug))
            .map(c => c.name);
        return names.join(", ") || "Tüm Ürünler";
    };

    // Close dropdowns
    useEffect(() => {
        const handleClickOutside = () => setIsSortOpen(false);
        if (isSortOpen) {
            window.addEventListener('click', handleClickOutside);
        }
        return () => window.removeEventListener('click', handleClickOutside);
    }, [isSortOpen]);

    const pendingPage = pending && showPending ? request?.page : undefined;
    const pageControl = (page: number, label: string, content: ReactNode, className = "") => {
        const base = `inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-2 text-xs font-bold tabular-nums outline-offset-4 transition-[color,background-color,border-color,transform] duration-[120ms] motion-reduce:transition-none ${className}`;
        if (page === currentPage) {
            return <span aria-current="page" aria-label={label} className={`${base} border-primary bg-primary text-white`}>{content}</span>;
        }
        if (page < 1 || page > totalPages) {
            return <span role="link" aria-disabled="true" aria-label={label} className={`${base} border-gray-200 text-gray-500`}>{content}</span>;
        }

        const params = pageParams(page);
        return (
            <Link
                href={params.size ? `/urunler?${params}` : "/urunler"}
                scroll={false}
                prefetch={false}
                onNavigate={event => { event.preventDefault(); navigate(params, page); }}
                aria-label={label}
                data-pending={pendingPage === page || undefined}
                className={`${base} text-primary hover:border-primary focus-visible:outline-2 focus-visible:outline-primary motion-safe:active:scale-95 ${pendingPage === page ? "border-primary bg-primary/5" : "border-gray-200"}`}
            >
                {content}
            </Link>
        );
    };

    return (
        <main className="max-w-[1440px] w-full mx-auto px-2 sm:px-3 md:px-6 lg:px-12 pt-24 md:pt-28 pb-20 md:pb-24 relative overflow-x-hidden md:overflow-x-visible">
            <dialog
                id="catalog-filters"
                ref={filterPanel}
                aria-labelledby="catalog-filter-title"
                onClose={() => setIsFilterOpen(filterPanel.current?.open ?? false)}
                onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
                className="store-filter-panel fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-80 max-w-[calc(100vw-1rem)] overflow-hidden bg-white p-0 text-primary shadow-2xl"
            >
                <div className="flex h-full flex-col">
                <div className="flex items-center justify-between p-6 border-b border-gray-100 flex-shrink-0">
                    <h2 id="catalog-filter-title" className="text-sm font-bold uppercase tracking-widest text-primary">Filtreler</h2>
                    <button type="button" aria-label="Filtreleri kapat" onClick={() => filterPanel.current?.close()} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-gray-100 focus-visible:outline-2">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6 border-transparent">
                    {/* Categories - Multi Select */}
                    <div className="border-b border-gray-100 pb-6">
                        <button aria-expanded={openSections.categories !== false} onClick={() => toggleSection("categories")} className="flex items-center justify-between w-full group">
                            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-800 group-hover:text-primary transition-colors">Kategoriler</h3>
                            <ChevronDown size={18} aria-hidden="true" className={`text-gray-500 motion-safe:transition-transform ${openSections.categories !== false ? "rotate-180" : ""}`} />
                        </button>
                        {openSections.categories !== false && (
                            <div className="space-y-3 mt-4">
                                {categories.map((c) => (
                                    <label key={c.id} className="flex items-center gap-3 cursor-pointer group select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4">
                                        <div className={`w-4 h-4 border transition-colors flex items-center justify-center ${selectedCats.includes(c.slug) ? "bg-primary border-primary" : "border-gray-300 group-hover:border-primary"}`}>
                                            {selectedCats.includes(c.slug) && <Check size={12} aria-hidden="true" className="text-white" />}
                                        </div>
                                        <input
                                            type="checkbox"
                                            className="sr-only"
                                            checked={selectedCats.includes(c.slug)}
                                            onChange={() => toggleCategory(c.slug)}
                                        />
                                        <span className={`text-sm ${selectedCats.includes(c.slug) ? "font-bold text-primary" : "text-gray-600 group-hover:text-primary"}`}>{c.name}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Dynamic Attributes */}
                    {attributes.map((attr) => {
                        const isOpen = openSections[`attr_${attr.slug}`];
                        return (
                            <div key={attr.id} className="border-b border-gray-100 pb-6">
                                <button aria-expanded={isOpen} onClick={() => toggleSection(`attr_${attr.slug}`)} className="flex items-center justify-between w-full group">
                                    <h3 className="text-xs font-bold uppercase tracking-widest text-gray-800 group-hover:text-primary transition-colors">{attr.name}</h3>
                                    <ChevronDown size={18} aria-hidden="true" className={`text-gray-500 motion-safe:transition-transform ${isOpen ? "rotate-180" : ""}`} />
                                </button>
                                {isOpen && (
                                    <div className="space-y-3 mt-4">
                                        {attr.values.length === 0 && <p className="text-xs text-gray-400">Seçenek yok</p>}
                                        {attr.values.map((val) => {
                                            const isSelected = selectedAttributes[attr.slug]?.includes(val.slug);
                                            return (
                                                <label key={val.id} className="flex items-center gap-3 cursor-pointer group select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4">
                                                    <div className={`w-4 h-4 border transition-colors flex items-center justify-center ${isSelected ? "bg-primary border-primary" : "border-gray-300 group-hover:border-primary"}`}>
                                                        {isSelected && <Check size={12} aria-hidden="true" className="text-white" />}
                                                    </div>
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only"
                                                        checked={!!isSelected}
                                                        onChange={() => toggleAttribute(attr.slug, val.slug)}
                                                    />
                                                    <span className={`text-sm ${isSelected ? "font-bold text-primary" : "text-gray-600 group-hover:text-primary"}`}>{val.value}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Price Range */}
                    <div className="pb-6">
                        <button aria-expanded={openSections.price !== false} onClick={() => toggleSection("price")} className="flex items-center justify-between w-full group">
                            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-800 group-hover:text-primary transition-colors">Fiyat Aralığı</h3>
                            <ChevronDown size={18} aria-hidden="true" className={`text-gray-500 motion-safe:transition-transform ${openSections.price !== false ? "rotate-180" : ""}`} />
                        </button>
                        {openSections.price !== false && (
                            <div className="space-y-4 mt-4">
                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label className="text-[10px] uppercase text-gray-400 font-bold mb-1 block">Min (TL)</label>
                                        <input
                                            type="number"
                                            value={minPrice}
                                            onChange={(e) => setMinPrice(e.target.value)}
                                            placeholder="0"
                                            className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:border-primary focus:ring-0 outline-none"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label className="text-[10px] uppercase text-gray-400 font-bold mb-1 block">Max (TL)</label>
                                        <input
                                            type="number"
                                            value={maxPrice}
                                            onChange={(e) => setMaxPrice(e.target.value)}
                                            placeholder="50000"
                                            className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:border-primary focus:ring-0 outline-none"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                </div>

                <div className="p-6 border-t border-gray-100 flex-shrink-0 bg-white space-y-3">
                    <button onClick={applyFilters} className="w-full bg-primary text-white h-12 text-xs font-bold uppercase tracking-widest hover:bg-black transition-colors rounded">
                        Filtreleri Uygula
                    </button>
                    <button onClick={clearFilters} className="w-full bg-transparent border border-gray-200 text-primary h-12 text-xs font-bold uppercase tracking-widest hover:bg-gray-50 transition-colors rounded">
                        Temizle
                    </button>
                </div>
                </div>
            </dialog>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 md:mb-12 gap-4 md:gap-6 relative z-[20] w-full">
                <div className="space-y-2 md:space-y-4 w-full">
                    <nav className="flex items-center flex-wrap gap-2 text-[10px] md:text-[11px] uppercase tracking-widest text-primary/40">
                        <Link href="/" className="hover:text-primary transition-colors">Anasayfa</Link>
                        <ChevronRight size={14} aria-hidden="true" />
                        <span className="text-primary font-medium">Koleksiyon</span>
                    </nav>
                    <h1 ref={titleRef} tabIndex={-1} className="scroll-mt-24 text-2xl sm:text-3xl md:text-4xl font-light tracking-tight text-primary capitalize break-words focus-visible:outline-2 focus-visible:outline-offset-4">{getPageTitle()}</h1>
                    <p className="text-primary/60 text-xs md:text-sm">{pending && showPending && !request?.page ? "Ürünler güncelleniyor…" : `Toplam ${totalItems} ürün`}</p>
                </div>

                <div className="flex items-center flex-wrap gap-2 sm:gap-4 w-full">
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-controls="catalog-filters"
                        aria-expanded={isFilterOpen}
                        onClick={() => { filterPanel.current?.showModal(); setIsFilterOpen(true); }}
                        className="flex min-h-11 flex-1 md:flex-none items-center justify-center gap-1 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 border border-gray-200 hover:border-primary hover:bg-primary hover:text-white transition-colors rounded group"
                    >
                        <SlidersHorizontal size={17} aria-hidden="true" />
                        <span className="text-[10px] sm:text-xs font-bold uppercase tracking-widest">Filtrele</span>
                    </button>

                    <div className="relative z-[30] flex-1 md:flex-none" onKeyDown={event => {
                        if (event.key === "Escape" && isSortOpen) {
                            setIsSortOpen(false);
                            event.currentTarget.querySelector("button")?.focus();
                        }
                    }}>
                        <button
                            aria-expanded={isSortOpen}
                            onClick={(e) => { e.stopPropagation(); setIsSortOpen(!isSortOpen); }}
                            className="flex min-h-11 items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 sm:py-3 border border-gray-200 rounded hover:border-gray-300 transition-colors bg-white w-full justify-between"
                        >
                            <div className="flex items-center gap-1 sm:gap-2">
                                <span className="text-[9px] sm:text-[10px] uppercase tracking-widest text-gray-400">Sırala:</span>
                                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-primary truncate max-w-[105px] max-[359px]:max-w-[72px] sm:max-w-none">
                                    {SORT_OPTIONS.find(o => o.value === sort)?.label || "Önerilenler"}
                                </span>
                            </div>
                            <ChevronDown size={16} aria-hidden="true" className={`text-gray-500 motion-safe:transition-transform ${isSortOpen ? "rotate-180" : ""}`} />
                        </button>

                        {isSortOpen && (
                            <div className="absolute top-full right-0 mt-1 w-full bg-white border border-gray-100 rounded-lg shadow-xl py-2 flex flex-col min-w-[160px] md:min-w-[200px]">
                                {SORT_OPTIONS.map((option) => (
                                    <button
                                        key={option.value}
                                        onClick={() => handleSortChange(option.value)}
                                        className={`px-4 py-2 text-left text-xs font-bold uppercase tracking-widest hover:bg-gray-50 transition-colors ${sort === option.value ? "text-primary bg-gray-50" : "text-gray-500"}`}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <p role="status" aria-atomic="true" className="sr-only">
                {pending && showPending
                    ? (pendingPage ? `Sayfa ${pendingPage} yükleniyor.` : "Ürünler güncelleniyor.")
                    : `${totalItems} ürün${totalPages > 1 ? `, sayfa ${currentPage} / ${totalPages}` : ""}.`}
            </p>
            <div aria-busy={pending}>
            {products.length === 0 ? (
                <div className="text-center py-32 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                    <SearchX size={36} strokeWidth={1.4} aria-hidden="true" className="mx-auto mb-4 text-gray-400" />
                    <h3 className="text-lg font-medium text-gray-900">Ürün Bulunamadı</h3>
                    <p className="text-gray-500 mt-2 text-sm">Arama kriterlerinize uygun ürün bulunmamaktadır.</p>
                    <button onClick={clearFilters} className="mt-6 text-xs font-bold uppercase tracking-widest text-primary border-b border-primary pb-1 hover:text-primary/60 transition-colors">
                        Filtreleri Temizle
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-2 sm:gap-x-3 md:gap-x-6 gap-y-6 sm:gap-y-8 md:gap-y-12 w-full">
                    {products.map((product, index) => {
                        const displayImage = getImageSrc(product.images[0] || product.variants.find(variant => variant.image)?.image || null);
                        return (
                            <Link key={product.id} href={`/urunler/${product.slug}`} className="group relative flex flex-col overflow-hidden rounded-[8px] sm:rounded-xl bg-white shadow-sm ring-1 ring-primary/5 transition-all hover:shadow-md w-full">
                                <div className="relative aspect-[4/5] overflow-hidden bg-primary/5">
                                    <ImageWithPlaceholder
                                        src={displayImage}
                                        alt={product.name}
                                        loading={index < 2 ? "eager" : "lazy"}
                                        decoding="async"
                                        className="motion-safe:group-hover:scale-105"
                                    />
                                    <FavoriteButton productId={product.id} variant="overlay" />
                                </div>
                                <div className="flex flex-1 flex-col p-2 sm:p-2.5 md:p-4">
                                    <div className="mb-1 sm:mb-1.5 md:mb-2 w-full">
                                        <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-gray-400 truncate">{product.category.name}</p>
                                        <h3 className="text-[11px] sm:text-xs md:text-sm font-semibold text-primary line-clamp-2 md:line-clamp-1 leading-tight mt-0.5">{product.name}</h3>
                                    </div>
                                    <div className="mt-auto flex flex-col xl:flex-row xl:items-center justify-between border-t border-primary/5 pt-2 md:pt-4 gap-1.5 md:gap-2">
                                        <div className="flex items-baseline flex-wrap gap-1 sm:gap-1.5 md:gap-2">
                                            <span className="text-xs sm:text-sm md:text-base font-bold text-gray-900">
                                                {product.discountedPrice ? formatPrice(Number(product.discountedPrice)) : formatPrice(Number(product.basePrice))}
                                            </span>
                                            {product.discountedPrice && (
                                                <span className="text-[9px] sm:text-[10px] md:text-xs text-gray-400 line-through">
                                                    {formatPrice(Number(product.basePrice))}
                                                </span>
                                            )}
                                        </div>
                                        {product.discountText && (
                                            <span className="text-[8px] sm:text-[9px] md:text-[10px] font-bold text-red-600 uppercase tracking-tight bg-red-50 px-1 sm:px-1.5 md:px-2 py-0.5 md:py-1 rounded text-center leading-none mt-1 xl:mt-0 w-fit">
                                                {product.discountText} 
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            )}
            </div>

            {totalPages > 1 && (
                <nav aria-label="Ürün sayfaları" className="mt-14 sm:mt-20">
                    <div className="flex items-center justify-center gap-2">
                        {pageControl(currentPage - 1, "Önceki sayfa", <><ChevronLeft aria-hidden="true" size={16} /><span className="sm:hidden">Önceki</span></>)}
                        <span aria-current="page" aria-label={`Sayfa ${currentPage} / ${totalPages}`} className="min-w-16 whitespace-nowrap px-2 text-center text-sm font-bold tabular-nums sm:hidden">
                            {currentPage} / {totalPages}
                        </span>
                        <div className="hidden items-center gap-2 sm:flex">
                            {getPageLinks(currentPage, totalPages).map(({ page, gap }) => (
                                <Fragment key={page}>
                                    {gap && <span aria-hidden="true" className="px-1 text-sm text-gray-500">…</span>}
                                    {pageControl(page, `Sayfa ${page}`, page)}
                                </Fragment>
                            ))}
                        </div>
                        {pageControl(currentPage + 1, "Sonraki sayfa", <><span className="sm:hidden">Sonraki</span><ChevronRight aria-hidden="true" size={16} /></>)}
                    </div>
                    <p aria-hidden="true" className="mt-2 min-h-4 text-center text-xs text-gray-600">
                        {pendingPage !== undefined ? `Sayfa ${pendingPage} yükleniyor…` : ""}
                    </p>
                </nav>
            )}
        </main>
    );
}
