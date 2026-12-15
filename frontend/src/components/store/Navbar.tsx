"use client";

import Link from "next/link";
import { ArrowUpRight, Gem, Heart, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import StoreDrawer from "./StoreDrawer";
import { useCartStore } from "@/store/cart";
import { useSession, signOut } from "next-auth/react";
import { useState, useEffect, useCallback, useRef } from "react";
import AuthSidebar from "../auth/AuthSidebar";
import NotificationBell from "./NotificationBell";
import Image from "next/image";
import { searchProducts } from "@/app/actions/search";

const storeLinks = [
    { href: "/urunler", label: "Koleksiyon" },
    { href: "/urunler?cat=cantalar", label: "Çantalar" },
    { href: "/urunler?cat=gozlukler", label: "Gözlükler" },
    { href: "/hikayemiz", label: "Hikayemiz" },
    { href: "/iletisim", label: "İletişim" },
];

export default function Navbar() {
    const count = useCartStore((s) => s.items.length);
    const { data: session, status } = useSession();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isAuthOpen, setIsAuthOpen] = useState(false);
    const [authIntent, setAuthIntent] = useState<"account" | "/sepet" | "/hesap/favorilerim" | null>(null);
    const [favoriteCount, setFavoriteCount] = useState(0);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    
    // Search states
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const searchRef = useRef<HTMLDivElement>(null);
    const searchTriggerRef = useRef<HTMLButtonElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Token süresi dolmuşsa veya user yoksa "unauthenticated" gibi davran
    const isAuthenticated = status === "authenticated" && !!session?.user;

    const fetchFavoriteCount = useCallback(() => {
        if (isAuthenticated) {
            fetch("/api/favorites")
                .then(res => {
                    if (!res.ok) return { count: 0 };
                    return res.json();
                })
                .then(data => setFavoriteCount(data.count || 0))
                .catch(() => setFavoriteCount(0));
        } else {
            setFavoriteCount(0);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        fetchFavoriteCount();
    }, [fetchFavoriteCount]);

    // Listen for favorite changes from FavoriteButton (debounced)
    useEffect(() => {
        let timeoutId: NodeJS.Timeout;
        const handler = () => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => fetchFavoriteCount(), 300);
        };
        window.addEventListener("favoriteChanged", handler);
        return () => {
            clearTimeout(timeoutId);
            window.removeEventListener("favoriteChanged", handler);
        };
    }, [fetchFavoriteCount]);

    // Outside click for search
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                searchRef.current && 
                !searchRef.current.contains(event.target as Node) &&
                searchTriggerRef.current &&
                !searchTriggerRef.current.contains(event.target as Node)
            ) {
                setIsSearchOpen(false);
            }
        };
        if (isSearchOpen) {
            document.addEventListener("mousedown", handleClickOutside);
        }
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [isSearchOpen]);

    // Search debounce
    useEffect(() => {
        let timeoutId: NodeJS.Timeout;
        if (searchQuery.trim().length >= 2) {
            setIsSearching(true);
            timeoutId = setTimeout(async () => {
                try {
                    const results = await searchProducts(searchQuery);
                    setSearchResults(results);
                } catch (error) {
                    console.error("Search failed", error);
                } finally {
                    setIsSearching(false);
                }
            }, 300);
        } else {
            setSearchResults([]);
            setIsSearching(false);
        }
        return () => clearTimeout(timeoutId);
    }, [searchQuery]);

    const handleAuthAction = (event: React.MouseEvent<HTMLAnchorElement>, destination: "/sepet" | "/hesap/favorilerim") => {
        if (isAuthenticated) return;
        event.preventDefault();
        setAuthIntent(destination);
        setIsAuthOpen(true);
    };

    function handleProfileClick() {
        if (isAuthenticated) setIsProfileOpen(true);
        else {
            setAuthIntent("account");
            setIsAuthOpen(true);
        }
    }

    const handleLogout = async () => {
        setIsLoggingOut(true);
        try {
            await fetch("/api/auth/logout", { method: "POST" });
        } catch {
            // Hata olsa bile çıkışı engelleme
        }
        signOut({ callbackUrl: "/" });
    };

    return (
        <header className="store-navbar fixed top-0 left-0 right-0 z-50 border-b border-primary/5 glass-header">
            <div className="max-w-[1440px] mx-auto px-2 sm:px-6 h-20 flex items-center justify-between gap-1">
                {/* Left: Logo & Navigation */}
                <div className="flex items-center gap-1 sm:gap-3 lg:gap-12 relative z-10 min-w-0">
                    <button type="button" className="size-11 lg:hidden grid place-items-center" aria-label="Alışveriş menüsü" aria-expanded={isMenuOpen} aria-controls="store-navigation" onClick={() => setIsMenuOpen(true)}>
                        <Menu size={21} strokeWidth={1.6} />
                    </button>
                    <Link href="/" className="text-lg sm:text-2xl font-extrabold tracking-tighter flex items-center gap-1 sm:gap-2 whitespace-nowrap">
                        <Gem className="hidden min-[370px]:block sm:size-7" aria-hidden="true" size={19} strokeWidth={1.65} />
                        L&apos;ELITE
                    </Link>
                    <nav aria-label="Mağaza" inert={isSearchOpen} className={`hidden lg:flex items-center gap-8 transition-opacity duration-200 ${isSearchOpen ? "opacity-0" : "opacity-100"}`}>
                        {storeLinks.map(({ href, label }) => (
                            <Link key={href} href={href} className="text-sm font-medium underline-offset-8 hover:underline">{label}</Link>
                        ))}
                    </nav>
                </div>

                {/* Full Width Search Overlay */}
                <div 
                    inert={!isSearchOpen}
                    onKeyDown={(event) => { if (event.key === "Escape") { setIsSearchOpen(false); searchTriggerRef.current?.focus(); } }}
                    className={`absolute inset-0 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md z-[60] flex items-center justify-center px-4 md:px-6 transition-all duration-300 ease-in-out ${
                        isSearchOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    }`}
                >
                    <div ref={searchRef} className="relative w-full max-w-3xl flex items-center gap-3 md:gap-4">
                        <form
                            action="/urunler" 
                            className="min-w-0 flex-1 flex items-center bg-white dark:bg-zinc-900 border border-primary/10 shadow-lg rounded-full overflow-hidden h-12"
                            onSubmit={(e) => {
                                if (!searchQuery.trim()) e.preventDefault();
                            }}
                        >
                            <Search aria-hidden="true" size={20} className="ml-4 mr-2 shrink-0 text-primary/60" />
                            <input
                                ref={searchInputRef}
                                name="q"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="min-w-0 flex-1 border-none bg-transparent focus:ring-0 text-base py-0 h-full !outline-none shadow-none"
                                placeholder="Marka, ürün ara..."
                                type="text"
                                autoComplete="off"
                            />
                            {searchQuery && (
                                <button type="button" onClick={() => { setSearchQuery(''); searchInputRef.current?.focus(); }} className="pr-4 hover:opacity-60 flex items-center justify-center">
                                    <span className="material-symbols-outlined text-sm bg-gray-100 rounded-full p-0.5">close</span>
                                </button>
                            )}
                        </form>
                        
                        <button 
                            type="button" 
                            onClick={() => setIsSearchOpen(false)}
                            className="w-10 h-10 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-full transition-colors flex-shrink-0"
                        >
                            <X aria-hidden="true" size={22} strokeWidth={1.6} />
                        </button>

                        {/* Search Results Dropdown */}
                        {searchQuery.trim().length >= 2 && (
                            <div className="absolute top-full left-0 right-0 mt-3 bg-white shadow-[0_10px_40px_rgba(0,0,0,0.15)] ring-1 ring-black/5 rounded-2xl overflow-hidden z-50"
                                 style={{ animation: "profileDropdownIn 0.2s ease-out" }}>
                                {isSearching ? (
                                    <div className="p-4 flex items-center justify-center text-sm text-primary/60">
                                        <div className="w-5 h-5 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                                        <span className="ml-3">Aranıyor...</span>
                                    </div>
                                ) : searchResults.length > 0 ? (
                                    <div className="max-h-[360px] overflow-y-auto custom-scrollbar">
                                        <div className="p-2 flex flex-col gap-1">
                                            {searchResults.map((product) => (
                                                <Link 
                                                    key={product.id} 
                                                    href={`/urunler/${product.slug}`}
                                                    onClick={() => {
                                                        setIsSearchOpen(false);
                                                        setSearchQuery("");
                                                    }}
                                                    className="flex items-start gap-3 p-2 hover:bg-primary/[0.03] rounded-lg transition-colors group/item"
                                                >
                                                    <div className="w-12 h-12 bg-gray-100 rounded-md overflow-hidden relative flex-shrink-0">
                                                        {product.image ? (
                                                            <Image 
                                                                src={product.image} 
                                                                alt={product.name}
                                                                fill
                                                                className="object-cover"
                                                                sizes="48px"
                                                            />
                                                        ) : (
                                                            <span className="material-symbols-outlined absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-gray-400">
                                                                image
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0 pr-2">
                                                        <h4 className="text-sm font-medium text-primary line-clamp-2 leading-tight group-hover/item:text-primary/70 transition-colors">
                                                            {product.name}
                                                        </h4>
                                                        <div className="mt-1 flex items-center gap-2">
                                                            {product.discountedPrice !== undefined ? (
                                                                <>
                                                                    <span className="text-xs font-semibold text-rose-500">
                                                                        {Number(product.discountedPrice).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                                                                    </span>
                                                                    <span className="text-[10px] text-primary/40 line-through">
                                                                        {Number(product.price).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                                                                    </span>
                                                                </>
                                                            ) : (
                                                                <span className="text-xs font-medium text-primary">
                                                                    {Number(product.price).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </Link>
                                            ))}
                                        </div>
                                        {searchResults.length >= 5 && (
                                            <Link 
                                                href={`/urunler?q=${encodeURIComponent(searchQuery)}`}
                                                onClick={() => setIsSearchOpen(false)}
                                                className="block w-full text-center text-xs font-medium text-primary bg-primary/5 hover:bg-primary/10 transition-colors py-3 border-t border-primary/5"
                                            >
                                                Tüm sonuçları gör
                                            </Link>
                                        )}
                                    </div>
                                ) : (
                                    <div className="p-6 text-center text-sm text-primary/60">
                                        <span className="material-symbols-outlined text-3xl mb-2 opacity-50 block">search_off</span>
                                        "{searchQuery}" için sonuç bulunamadı.
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-0 lg:gap-2 relative z-10">
                    {/* Search Trigger Icon */}
                    <button
                        aria-label="Ürün ara"
                        aria-expanded={isSearchOpen}
                        ref={searchTriggerRef}
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsSearchOpen(true);
                            setTimeout(() => searchInputRef.current?.focus(), 50);
                        }}
                        className="hover:opacity-60 transition-opacity flex size-11 items-center justify-center"
                    >
                        <Search aria-hidden="true" size={22} strokeWidth={1.6} />
                    </button>
                    <button type="button" aria-label="Hesabım" aria-expanded={isProfileOpen || (isAuthOpen && authIntent === "account")} onClick={handleProfileClick} className="hover:opacity-60 transition-opacity flex size-11 items-center justify-center">
                        <UserRound aria-hidden="true" size={22} strokeWidth={1.6} />
                    </button>
                    <div className="hidden min-[370px]:block"><NotificationBell isAuthenticated={isAuthenticated} /></div>

                    <Link
                        aria-label="Favorilerim"
                        href="/hesap/favorilerim"
                        onClick={event => handleAuthAction(event, "/hesap/favorilerim")}
                        className="hover:opacity-60 transition-opacity relative flex size-11 items-center justify-center"
                    >
                        <Heart aria-hidden="true" size={22} strokeWidth={1.6} />
                        {favoriteCount > 0 && (
                            <span className="absolute -top-1 -right-1 bg-primary text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                                {favoriteCount}
                            </span>
                        )}
                    </Link>

                    <Link
                        aria-label="Sepetim"
                        href="/sepet"
                        onClick={event => handleAuthAction(event, "/sepet")}
                        className="hover:opacity-60 transition-opacity relative flex size-11 items-center justify-center"
                    >
                        <ShoppingBag aria-hidden="true" size={22} strokeWidth={1.6} />
                        {count > 0 && (
                            <span className="absolute -top-1 -right-1 bg-primary text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                                {count}
                            </span>
                        )}
                    </Link>
                </div>
            </div>
            <StoreDrawer id="store-navigation" title="Alışveriş" open={isMenuOpen} onDismiss={() => setIsMenuOpen(false)}>
                <nav className="store-drawer-nav" aria-label="Mobil mağaza">
                    {storeLinks.map(({ href, label }) => (
                        <Link key={href} href={href} onClick={() => setIsMenuOpen(false)}>{label}<ArrowUpRight size={19} strokeWidth={1.4} /></Link>
                    ))}
                </nav>
            </StoreDrawer>
            <StoreDrawer id="store-account" title="Hesabım" side="right" open={isProfileOpen && isAuthenticated} onDismiss={() => setIsProfileOpen(false)}>
                <nav className="store-drawer-nav" aria-label="Hesap menüsü">
                    <Link href="/hesap/bilgilerim" onClick={() => setIsProfileOpen(false)}>Profilim <ArrowUpRight size={19} /></Link>
                    <Link href="/hesap/siparisler" onClick={() => setIsProfileOpen(false)}>Siparişlerim <ArrowUpRight size={19} /></Link>
                    <Link href="/hesap/ayarlar" onClick={() => setIsProfileOpen(false)}>Hesap Ayarları <ArrowUpRight size={19} /></Link>
                    <button type="button" onClick={handleLogout} disabled={isLoggingOut}>{isLoggingOut ? "Çıkış yapılıyor…" : "Çıkış yap"}</button>
                </nav>
            </StoreDrawer>
            {authIntent && <AuthSidebar isOpen={isAuthOpen} destination={authIntent} onClose={() => setIsAuthOpen(false)} />}

            {/* Dropdown animation */}
            <style jsx>{`
                @keyframes profileDropdownIn {
                    from {
                        opacity: 0;
                        transform: translateY(-8px) scale(0.96);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0) scale(1);
                    }
                }
            `}</style>
        </header>
    );
}
