import { db } from "@/lib/db";
import ProductsClient from "./ProductsClient";
import { Prisma } from "@prisma/client";
import { getActiveCampaigns, getBestDiscountForProduct } from "@/lib/discounts";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ProductsPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const params = await searchParams;
    const { page, minPrice, maxPrice, sort, q } = params;

    const rawCat = params.cat;
    // Normalize category to array
    const categorySlugs = Array.isArray(rawCat)
        ? rawCat
        : typeof rawCat === "string"
            ? [rawCat]
            : [];

    const requestedPage = typeof page === "string" && /^[1-9]\d*$/.test(page) ? Number(page) : 1;
    const itemsPerPage = 24;

    const min = typeof minPrice === "string" ? parseFloat(minPrice) : undefined;
    const max = typeof maxPrice === "string" ? parseFloat(maxPrice) : undefined;

    // Fetch Attributes for Sidebar
    const attributes = await db.attribute.findMany({
        include: {
            values: {
                orderBy: { sortOrder: 'asc' }
            }
        },
        orderBy: { sortOrder: 'asc' }
    });

    // 1. Identify valid attribute slugs
    const attributeSlugs = attributes.map(a => a.slug);

    // 2. Parse selected attributes from params
    const selectedAttributes: Record<string, string[]> = {};
    for (const key of Object.keys(params)) {
        if (attributeSlugs.includes(key)) {
            const val = params[key];
            if (val) {
                selectedAttributes[key] = Array.isArray(val) ? val : [val];
            }
        }
    }

    // 3. Construct Where Clause
    const where: Prisma.ProductWhereInput = {
        isActive: true,
        // Category Filter (OR logic: product in ANY of selected categories)
        ...(categorySlugs.length > 0 && {
            category: { slug: { in: categorySlugs } }
        }),
        // Price Filter
        ...((min !== undefined || max !== undefined) && {
            basePrice: {
                ...(min !== undefined && { gte: min }),
                ...(max !== undefined && { lte: max }),
            }
        }),
        // Search Filter
        ...(q && typeof q === "string" && {
            OR: [
                { name: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
                { category: { name: { contains: q, mode: "insensitive" } } },
            ]
        })
    };

    // Attribute Filter (AND logic: product must match ALL selected attribute TYPES)
    if (Object.keys(selectedAttributes).length > 0) {
        where.AND = Object.entries(selectedAttributes).map(([_, values]) => ({
            variants: {
                some: {
                    attributes: {
                        some: {
                            attributeValue: {
                                slug: { in: values }
                            }
                        }
                    }
                }
            }
        }));
    }

    const isDiscountSort = sort === "discount_desc";
    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: "desc" };
    if (sort === "price_asc") orderBy = { basePrice: "asc" };
    else if (sort === "price_desc") orderBy = { basePrice: "desc" };
    else if (sort === "newest") orderBy = { createdAt: "desc" };

    const totalItems = await db.product.count({ where });
    const totalPages = Math.ceil(totalItems / itemsPerPage);
    const currentPage = Math.min(requestedPage, Math.max(1, totalPages));

    if (page !== undefined && page !== String(currentPage)) {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
            if (key === "page" || value === undefined) continue;
            for (const entry of Array.isArray(value) ? value : [value]) query.append(key, entry);
        }
        if (currentPage > 1) query.set("page", String(currentPage));
        redirect(query.size ? `/urunler?${query}` : "/urunler");
    }

    // For discount sort, we need to fetch all matching products to sort by calculated discount
    const fetchAll = isDiscountSort;

    const products = await db.product.findMany({
        where,
        include: {
            category: true,
            variants: {
                include: {
                    attributes: {
                        include: {
                            attributeValue: true
                        }
                    }
                }
            }
        },
        orderBy: [orderBy, { id: "asc" }],
        ...(fetchAll ? {} : {
            skip: (currentPage - 1) * itemsPerPage,
            take: itemsPerPage,
        }),
    });

    const activeCampaigns = await getActiveCampaigns();

    const serializedProducts = products.map(p => {
        const discountData = getBestDiscountForProduct(p, activeCampaigns);
        let discountText = discountData.discountText;
        let discountedPrice = discountData.discountedPrice;
        let discountPercent = discountData.discountPercent;

        return {
            ...p,
            basePrice: p.basePrice.toString(),
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
            discountText,
            discountedPrice: discountedPrice?.toString() || undefined,
            discountPercent,
            category: {
                ...p.category,
                createdAt: p.category.createdAt.toISOString(),
                updatedAt: p.category.updatedAt.toISOString(),
            },
            variants: p.variants.map(v => ({
                ...v,
                price: v.price.toString(),
                createdAt: v.createdAt.toISOString(),
                updatedAt: v.updatedAt.toISOString(),
            }))
        };
    });

    // If discount sort, sort by discount percent descending, then paginate in JS
    let finalProducts = serializedProducts;
    if (isDiscountSort) {
        finalProducts = serializedProducts
            .sort((a, b) => b.discountPercent - a.discountPercent)
            .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    }

    const categories = await db.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
    });

    return (
        <ProductsClient
            products={finalProducts}
            categories={categories}
            attributes={attributes}
            totalItems={totalItems}
            currentPage={currentPage}
            totalPages={totalPages}
        />
    );
}

