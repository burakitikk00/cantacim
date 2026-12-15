import Link from "next/link";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/utils";
import { getImageSrc } from "@/lib/image-helpers";
import { getActiveCampaigns, getBestDiscountForProduct } from "@/lib/discounts";
import ImageWithPlaceholder from "@/components/store/ImageWithPlaceholder";
import EditorialRail from "@/components/store/EditorialRail";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
    // Fetch categories from DB
    const categories = await db.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
    });

    // Find "cantalar" category slug for the banner link
    const bagCategory = categories.find(c => c.slug === "cantalar");
    const bagCatSlug = bagCategory?.slug || "cantalar";

    // Best Sellers: group OrderItems by productId (via variant), count total sold
    const bestSellerData = await db.orderItem.groupBy({
        by: ["variantId"],
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 20,
    });

    const bestSellerVariantIds = bestSellerData.map(d => d.variantId);

    // Get products for those variants
    const bestSellerVariants = await db.productVariant.findMany({
        where: { id: { in: bestSellerVariantIds } },
        include: {
            product: {
                include: {
                    category: true,
                    brand: true,
                    variants: {
                        where: { image: { not: null } },
                        take: 1,
                        select: { image: true },
                    },
                }
            }
        }
    });

    // Deduplicate by product id and build best sellers list
    const seenProductIds = new Set<string>();
    const bestSellers: Array<{
        id: string;
        name: string;
        slug: string;
        brand: string;
        price: string;
        oldPrice?: string;
        img: string;
        discount?: string;
        alternate?: string;
    }> = [];

    const activeCampaigns = await getActiveCampaigns();

    for (const variantId of bestSellerVariantIds) {
        const variant = bestSellerVariants.find(v => v.id === variantId);
        if (!variant || !variant.product.isActive) continue;
        if (seenProductIds.has(variant.product.id)) continue;
        seenProductIds.add(variant.product.id);

        const p = variant.product;
        
        const discountData = getBestDiscountForProduct(p, activeCampaigns);
        let discountText = discountData.discountText;
        let discountedPrice = discountData.discountedPrice;

        bestSellers.push({
            id: p.id,
            name: p.name,
            slug: p.slug,
            brand: p.brand?.name || p.category.name,
            price: discountedPrice ? formatPrice(discountedPrice) : formatPrice(Number(p.basePrice)),
            oldPrice: discountedPrice ? formatPrice(Number(p.basePrice)) : undefined,
            img: getImageSrc(p.images[0] || p.variants?.find((v: { image: string | null }) => v.image)?.image || null),
            alternate: p.images[1] ? getImageSrc(p.images[1]) : undefined,
            discount: discountText,
        });

        if (bestSellers.length >= 8) break;
    }

    // If not enough best sellers from orders, fill with featured/recent products
    if (bestSellers.length < 4) {
        const fillerProducts = await db.product.findMany({
            where: {
                isActive: true,
                id: { notIn: Array.from(seenProductIds) },
            },
            include: {
                category: true,
                brand: true,
                variants: {
                    where: { image: { not: null } },
                    take: 1,
                    select: { image: true },
                },
            },
            orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
            take: 8 - bestSellers.length,
        });

        for (const p of fillerProducts) {
            const discountData = getBestDiscountForProduct(p, activeCampaigns);
            let discountText = discountData.discountText;
            let discountedPrice = discountData.discountedPrice;

            bestSellers.push({
                id: p.id,
                name: p.name,
                slug: p.slug,
                brand: p.brand?.name || p.category.name,
                price: discountedPrice ? formatPrice(discountedPrice) : formatPrice(Number(p.basePrice)),
                oldPrice: discountedPrice ? formatPrice(Number(p.basePrice)) : undefined,
                img: getImageSrc(p.images[0] || null),
                alternate: p.images[1] ? getImageSrc(p.images[1]) : undefined,
                discount: discountText,
            });
        }
    }

    return (
        <main className="editorial-home">
            <section className="editorial-hero" aria-labelledby="hero-title">
                <div className="editorial-hero-scene">
                    <picture>
                        <source media="(max-width: 767px)" srcSet="/editorial/lelite-campaign-mobile.webp" />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/editorial/lelite-campaign.webp" alt="" fetchPriority="high" decoding="async" width={512} height={512} />
                    </picture>
                </div>
                <div className="editorial-hero-content">
                    <h1 id="hero-title"><span><b>Zamansız şıklık,</b></span><span><b>elit dokunuşlar.</b></span></h1>
                    <p>Dünyaca ünlü markaların çanta ve aksesuar koleksiyonlarını keşfedin.</p>
                    <Link href="/urunler" className="editorial-action">Koleksiyonu incele <ArrowRight size={20} strokeWidth={1.5} /></Link>
                </div>
                <a href="#koleksiyonlar" className="editorial-hero-next">Kategoriler <ArrowDown size={16} /></a>
            </section>

            <section id="koleksiyonlar" className="editorial-collections" aria-labelledby="collections-title">
                <div className="editorial-section-head">
                    <h2 id="collections-title">Koleksiyonlar</h2>
                    <Link href="/urunler" className="editorial-text-link">Tüm ürünler <ArrowRight size={18} /></Link>
                </div>
                <div className="editorial-category-grid">
                    {categories.slice(0, 3).map((category) => (
                        <Link key={category.id} href={`/urunler?cat=${category.slug}`} className="editorial-category">
                            <div className="editorial-category-media">
                                <div className="editorial-category-image">
                                    <ImageWithPlaceholder alt="" src={getImageSrc(category.image)} loading="lazy" decoding="async" />
                                </div>
                            </div>
                            <div className="editorial-category-label"><h3>{category.name}</h3><ArrowUpRight size={20} strokeWidth={1.5} /></div>
                        </Link>
                    ))}
                </div>
            </section>

            <EditorialRail products={bestSellers} />

            <section className="editorial-campaigns" aria-label="Sezon seçkileri">
                <Link href={`/urunler?cat=${bagCatSlug}`} className="editorial-campaign">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt="" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDb17di4d60daPHp5D8RQL-TxFLukaIfl9TLn-JmqmApYutxSVokeEaojn9JAGz6fK0IRMf8dbYr7ax6kFZgldkCshn_j2zbfMOfDlx_VLQTQFj4x7ycKCiMD3AZrpRG1qcwQTxAwq8kslXhv58iyRk8-8fGfrirUO-0Ju3ThuENiCOuEOlITa9ZJHPA60JxwlEtTEMBnmIu07sLzxROzA4EhKyT0aeGZWDHHL2LH9hhRKQIaVA4SESTY5ssrl7woy43WHGEFkZsvtJ" loading="lazy" decoding="async" />
                    <div><h2>Yeni sezon çantalar</h2><span>İncele <ArrowUpRight size={18} /></span></div>
                </Link>
                <Link href="/urunler?sort=discount_desc" className="editorial-campaign">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt="" src="https://lh3.googleusercontent.com/aida-public/AB6AXuBXIoLl2c9XNQsWVmvmNisaFD4XT8Lo2z6mTlgIxmfwq7Ch3r61Em6G-RUDjTz1e9G5xC55oZJAagmRne53C9t9uCI5uNAfVGfLkEdybK6J4x9nQGCyLQ3ixCb1S6DSUms53MV8iqnymviCTKabjKt74jv49MZ65Tk8GEuatZIALkqLN5HhUYnC9vQZ-VZFkwZ5bPQo5XZQ1s4IYqSM82CBLWN3MPCyFiU4-KyS_oyb515aY4-a6QIo_AsWqaSYpnda4JUf3vSFbg0H" loading="lazy" decoding="async" />
                    <div><h2>Özel indirimler</h2><span>Seçkiyi gör <ArrowUpRight size={18} /></span></div>
                </Link>
            </section>

            <section className="editorial-story">
                <div className="editorial-story-image">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt="" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDBukMJrg8RFeExwrpeZtec1Ig-Ej7b0dS0CdFF3SKOO3fG8JLSn3cVSK0NBni0JxTpoALfKJ8f4B1DstZvLEopEJGkvRroaLgk_YgRU04feQudX6vLkcvIbtmSSaa5zk0ZAz62ryVLUsUQQDhlDd07u29VZ5Pc7EhmPHR9lCLq1W4po8d5fq0GSpUhk2NcbyS0jV1wc1bpFWiyB7Hz-P4KZfTFJh42SpqYYUlGI3ev8obk2lGStsKJ55r42GoFuiuWTQt6YK9CL_ND" loading="lazy" decoding="async" />
                </div>
                <div className="editorial-story-copy">
                    <h2>Zarafetin ve kalitenin buluştuğu nokta</h2>
                    <p>Her bir parçanın arkasındaki ustalığı ve tasarım mirasını, dünyanın saygın moda evlerinden özenle seçtiğimiz koleksiyonlarla buluşturuyoruz.</p>
                    <Link href="/hikayemiz" className="editorial-text-link">Hikayemizi keşfet <ArrowRight size={18} /></Link>
                </div>
            </section>
        </main>
    );
}
