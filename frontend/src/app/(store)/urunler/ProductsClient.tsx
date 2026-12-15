"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatPrice } from "@/lib/utils";
import { getImageSrc } from "@/lib/image-helpers";
import EditorialProductCard from "@/components/store/EditorialProductCard";
import StoreDrawer from "@/components/store/StoreDrawer";
import { SlidersHorizontal, X } from "lucide-react";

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

    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isPending, startTransition] = useTransition();
    const cats = searchParams.getAll("cat");
    const appliedAttributes = Object.fromEntries(attributes.map(attribute => [attribute.slug, searchParams.getAll(attribute.slug)]));
    const qParam = searchParams.get("q") || "";
    const sort = searchParams.get("sort") || "recommended";

    const [selectedCats, setSelectedCats] = useState<string[]>([]);
    const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string[]>>({});
    const [minPrice, setMinPrice] = useState("");
    const [maxPrice, setMaxPrice] = useState("");
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({ categories: true, price: false });

    function toggleSection(section: string) {
        setOpenSections(previous => ({ ...previous, [section]: !previous[section] }));
    }

    function openFilters() {
        setSelectedCats(cats);
        setSelectedAttributes(appliedAttributes);
        setMinPrice(searchParams.get("minPrice") || "");
        setMaxPrice(searchParams.get("maxPrice") || "");
        setIsFilterOpen(true);
    }

    function navigate(changes: Record<string, string | string[]>, scroll = true) {
        const params = new URLSearchParams(searchParams);
        if (!("page" in changes)) params.delete("page");
        for (const [key, value] of Object.entries(changes)) {
            params.delete(key);
            for (const entry of Array.isArray(value) ? value : [value]) {
                if (entry) params.append(key, entry);
            }
        }
        const query = params.toString();
        startTransition(() => router.push(query ? `/urunler?${query}` : "/urunler", { scroll }));
    }

    function applyFilters() {
        navigate({ ...Object.fromEntries(attributes.map(attribute => [attribute.slug, selectedAttributes[attribute.slug] || []])), cat: selectedCats, minPrice, maxPrice });
        setIsFilterOpen(false);
    }

    function clearDraft() {
        setSelectedCats([]);
        setSelectedAttributes({});
        setMinPrice("");
        setMaxPrice("");
    }

    function clearFilters() {
        navigate({ ...Object.fromEntries(attributes.map(attribute => [attribute.slug, []])), cat: [], minPrice: "", maxPrice: "" });
    }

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

    const categoryNames = categories.filter(category => cats.includes(category.slug)).map(category => category.name);
    const title = qParam ? `“${qParam}” için sonuçlar` : categoryNames.join(", ") || "Tüm ürünler";
    const visibleFilters = [
        ...categories.filter(category => cats.includes(category.slug)).map(category => ({ key: "cat", value: category.slug, label: category.name })),
        ...attributes.flatMap(attribute => attribute.values.filter(value => appliedAttributes[attribute.slug].includes(value.slug))
            .map(value => ({ key: attribute.slug, value: value.slug, label: value.value }))),
        ...["minPrice", "maxPrice"].flatMap(key => {
            const value = searchParams.get(key);
            return value ? [{ key, value, label: `${key === "minPrice" ? "En az" : "En çok"} ${formatPrice(Number(value))}` }] : [];
        }),
    ];

    return (
        <main className="editorial-catalog max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12 pt-25 md:pt-32 pb-20">
            <StoreDrawer id="catalog-filters" title="Filtreler" open={isFilterOpen} onDismiss={() => setIsFilterOpen(false)}>
                <div className="flex-1 overflow-y-auto p-6 space-y-6 border-transparent">
                    {/* Categories - Multi Select */}
                    <div className="border-b border-gray-100 pb-6">
                        <button aria-expanded={!!openSections.categories} onClick={() => toggleSection("categories")} className="flex items-center justify-between w-full group">
                            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-800 group-hover:text-primary transition-colors">Kategoriler</h3>
                            <span className={`material-symbols-outlined text-gray-400 transition-transform ${openSections.categories !== false ? "rotate-180" : ""}`}>expand_more</span>
                        </button>
                        {openSections.categories !== false && (
                            <div className="space-y-1 mt-3">
                                {categories.map((c) => (
                                    <label key={c.id} className="flex items-center gap-3 min-h-10 cursor-pointer group select-none">

                                        <input
                                            type="checkbox"
                                            className="size-4 shrink-0 accent-primary"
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
                                <button aria-expanded={!!isOpen} onClick={() => toggleSection(`attr_${attr.slug}`)} className="flex items-center justify-between w-full group">
                                    <h3 className="text-xs font-bold uppercase tracking-widest text-gray-800 group-hover:text-primary transition-colors">{attr.name}</h3>
                                    <span className={`material-symbols-outlined text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`}>expand_more</span>
                                </button>
                                {isOpen && (
                                    <div className="space-y-1 mt-3">
                                        {attr.values.length === 0 && <p className="text-xs text-gray-400">Seçenek yok</p>}
                                        {attr.values.map((val) => {
                                            const isSelected = selectedAttributes[attr.slug]?.includes(val.slug);
                                            return (
                                                <label key={val.id} className="flex items-center gap-3 min-h-10 cursor-pointer group select-none">

                                                    <input
                                                        type="checkbox"
                                                        className="size-4 shrink-0 accent-primary"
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
                        <button aria-expanded={!!openSections.price} onClick={() => toggleSection("price")} className="flex items-center justify-between w-full group">
                            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-800 group-hover:text-primary transition-colors">Fiyat Aralığı</h3>
                            <span className={`material-symbols-outlined text-gray-400 transition-transform ${openSections.price !== false ? "rotate-180" : ""}`}>expand_more</span>
                        </button>
                        {openSections.price !== false && (
                            <div className="space-y-4 mt-4">
                                <div className="flex gap-4">
                                    <div className="flex-1">
                                        <label htmlFor="catalog-min-price" className="text-xs text-gray-600 font-semibold mb-1 block">En düşük fiyat (TL)</label>
                                        <input
                                            id="catalog-min-price" type="number" min="0" inputMode="decimal"
                                            value={minPrice}
                                            onChange={(e) => setMinPrice(e.target.value)}
                                            placeholder="0"
                                            className="w-full border border-gray-200 rounded px-3 py-2 text-sm focus:border-primary focus:ring-0 outline-none"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label htmlFor="catalog-max-price" className="text-xs text-gray-600 font-semibold mb-1 block">En yüksek fiyat (TL)</label>
                                        <input
                                            id="catalog-max-price" type="number" min="0" inputMode="decimal"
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
                    <button onClick={clearDraft} className="w-full bg-transparent border border-gray-200 text-primary h-12 text-xs font-bold uppercase tracking-widest hover:bg-gray-50 transition-colors rounded">
                        Temizle
                    </button>
                </div>
            </StoreDrawer>
            <div className="catalog-heading mb-6 md:mb-8">
                <nav aria-label="Sayfa konumu" className="flex items-center gap-2 text-xs text-gray-600 mb-4">
                    <Link href="/" className="hover:underline">Ana sayfa</Link><span aria-hidden>/</span><span>Koleksiyon</span>
                </nav>
                <div className="overflow-clip pb-2"><h1 key={title} className="break-words">{title}</h1></div>
            </div>
            <div className="catalog-toolbar flex flex-wrap items-center justify-between gap-2 py-2 mb-5">
                <button type="button" onClick={openFilters} aria-expanded={isFilterOpen} aria-controls="catalog-filters" className="flex min-h-11 items-center gap-2 text-sm font-bold">
                    <SlidersHorizontal size={18} /> Filtrele {visibleFilters.length > 0 && `(${visibleFilters.length})`}
                </button>
                <p className="order-last sm:order-0 w-full sm:w-auto text-sm text-gray-600" role="status">{isPending ? "Sonuçlar güncelleniyor…" : `${totalItems} ürün`}</p>
                <label className="flex min-h-11 items-center gap-1 text-sm text-gray-700">
                    <span className="sr-only">Ürünleri sırala</span>
                    <select className="min-h-11 max-w-[46vw] px-2 bg-white font-semibold text-primary" value={sort} onChange={event => navigate({ sort: event.target.value }, false)}>
                        {SORT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                </label>
            </div>
            {visibleFilters.length > 0 && (
                <div className="catalog-filters" aria-label="Uygulanan filtreler">
                    {visibleFilters.map(({ key, value, label }) => (
                        <button type="button" key={key + value} onClick={() => navigate({ [key]: searchParams.getAll(key).filter(entry => entry !== value) }, false)} aria-label={label + " filtresini kaldır"}>
                            {label}<X size={14} />
                        </button>
                    ))}
                    <button type="button" onClick={clearFilters}>Tümünü temizle</button>
                </div>
            )}

            {products.length === 0 ? (
                <div className="text-center py-32 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                    <span className="material-symbols-outlined text-4xl text-gray-300 mb-4">search_off</span>
                    <h3 className="text-lg font-medium text-gray-900">Ürün Bulunamadı</h3>
                    <p className="text-gray-500 mt-2 text-sm">Arama kriterlerinize uygun ürün bulunmamaktadır.</p>
                    <button onClick={clearFilters} className="mt-6 text-xs font-bold uppercase tracking-widest text-primary border-b border-primary pb-1 hover:text-primary/60 transition-colors">
                        Filtreleri Temizle
                    </button>
                </div>
            ) : (
                <div aria-busy={isPending} className="catalog-grid grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 w-full">
                    {products.map((product, index) => {
                        const firstImage = product.images[0] || product.variants.find(variant => variant.image)?.image;
                        const alternate = getImageSrc(product.images.find(photo => photo !== firstImage));
                        return <EditorialProductCard key={product.id} priority={index < 4} product={{
                            id: product.id,
                            name: product.name,
                            slug: product.slug,
                            brand: product.category.name,
                            img: getImageSrc(firstImage),
                            alternate: alternate === "/placeholder.jpg" ? undefined : alternate,
                            price: formatPrice(Number(product.discountedPrice || product.basePrice)),
                            oldPrice: product.discountedPrice ? formatPrice(Number(product.basePrice)) : undefined,
                            discount: product.discountText,
                        }} />;
                    })}
                </div>
            )}

            {totalPages > 1 && (
                <div className="mt-12 flex flex-wrap justify-center items-center gap-2">

                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                        <button
                            key={p}
                            onClick={() => navigate({ page: String(p) })}
                            aria-current={currentPage === p ? "page" : undefined}
                            className={`w-11 h-11 flex items-center justify-center rounded-full text-xs font-bold transition-all ${currentPage === p ? "bg-primary text-white border-primary" : "border border-gray-200 hover:border-gray-400 text-gray-600"}`}
                        >
                            {p}
                        </button>
                    ))}
                </div>
            )}
        </main>
    );
}
