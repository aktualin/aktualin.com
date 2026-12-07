"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { NavigationItem } from "@/lib/content";
import { StoryCard } from "@/app/components/story-card";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function AktualinLogo() {
  return (
    <Link href="/" aria-label="Aktualin — Beranda" className="flex items-center">
      <span className="font-serif text-2xl font-bold leading-none tracking-tight text-white sm:text-[1.6rem]">
        Aktualin<span className="text-brand">.</span>
      </span>
    </Link>
  );
}

function navItemClass(active: boolean) {
  return `relative flex h-12 items-center px-3 text-sm font-semibold transition-colors ${
    active ? "text-brand" : "text-ink-soft hover:text-ink"
  }`;
}

function ActiveRule() {
  return <span aria-hidden className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-brand" />;
}

function SearchForm({
  onSubmitted,
  autoFocus = false,
}: {
  onSubmitted?: () => void;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    router.push(`/cari?q=${encodeURIComponent(trimmed)}`);
    onSubmitted?.();
  }

  return (
    <form onSubmit={handleSubmit} role="search" className="flex w-full items-center">
      <input
        type="search"
        name="q"
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Cari berita, topik, atau kata kunci…"
        aria-label="Cari"
        className="h-11 w-full rounded-l-lg border border-line-strong px-4 text-sm outline-none focus:border-ink"
      />
      <button
        type="submit"
        className="h-11 shrink-0 rounded-r-lg bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
      >
        Cari
      </button>
    </form>
  );
}

export function SiteHeader({ navigation }: { navigation: NavigationItem[] }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Close the overlays whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  const isActive = (slug: string) =>
    pathname === `/${slug}` || pathname.startsWith(`/${slug}/`);

  return (
    <header className="sticky top-0 z-40 bg-surface">
      {/* Masthead */}
      <div className="bg-masthead text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Buka menu"
                className="flex h-9 w-9 items-center justify-center rounded-md -ml-2 lg:hidden"
              >
                <span className="relative block h-4 w-5">
                  <span className="absolute left-0 top-0 h-0.5 w-full bg-white" />
                  <span className="absolute left-0 top-[7px] h-0.5 w-full bg-white" />
                  <span className="absolute left-0 top-[14px] h-0.5 w-full bg-white" />
                </span>
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="bg-surface text-ink">
              <SheetHeader>
                <SheetTitle className="text-left">
                  <span className="font-serif text-xl font-bold">Aktualin<span className="text-brand">.</span></span>
                </SheetTitle>
              </SheetHeader>
              <div className="px-4 pb-6">
                <SearchForm onSubmitted={() => setMenuOpen(false)} />
                <ul className="mt-4">
                  <li className="border-b border-line">
                    <Link href="/" className="block py-3 text-sm font-bold">
                      Beranda
                    </Link>
                  </li>
                  {navigation.map((item) => (
                    <li key={item.slug} className="border-b border-line">
                      <Link href={`/${item.slug}`} className="block py-3 text-sm font-bold">
                        {item.name}
                      </Link>
                      {item.children.length > 0 && (
                        <ul className="pb-2 pl-4">
                          {item.children.map((child) => (
                            <li key={child.slug}>
                              <Link href={`/${child.slug}`} className="block py-2 text-sm text-ink-soft">
                                {child.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                  <li>
                    <Link href="/topik" className="block py-3 text-sm font-bold">
                      Topik
                    </Link>
                  </li>
                </ul>
              </div>
            </SheetContent>
          </Sheet>

          <AktualinLogo />

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/topik"
              className="hidden text-sm font-semibold text-white/80 hover:text-white sm:block"
            >
              Topik
            </Link>
            <span aria-hidden className="hidden h-5 w-px bg-white/25 sm:block" />
            <button
              type="button"
              onClick={() => setSearchOpen((open) => !open)}
              aria-expanded={searchOpen}
              className="flex items-center gap-2 text-sm font-semibold text-white hover:text-white/80"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span className="hidden sm:inline">Cari</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary navigation (desktop) — sections with children open a mega panel */}
      <NavigationMenu
        aria-label="Kategori utama"
        delayDuration={120}
        className="mx-auto hidden w-full max-w-6xl justify-start border-b border-line bg-surface px-4 lg:flex"
      >
        <NavigationMenuList className="justify-start gap-1">
          <NavigationMenuItem>
            <NavigationMenuLink asChild>
              <Link href="/" className={navItemClass(pathname === "/")}>
                Beranda
                {pathname === "/" && <ActiveRule />}
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>

          {navigation.map((item) => {
            const active = isActive(item.slug);
            const hasPanel = item.children.length > 0 || item.featured.length > 0;

            return (
              <NavigationMenuItem key={item.slug}>
                {hasPanel ? (
                  <>
                    <NavigationMenuTrigger className={navItemClass(active)}>
                      {item.name}
                      {active && <ActiveRule />}
                    </NavigationMenuTrigger>
                    <NavigationMenuContent className="p-0">
                      <div className="grid w-[min(72rem,90vw)] grid-cols-[15rem_1fr] gap-8 p-6">
                        <div>
                          <Link
                            href={`/${item.slug}`}
                            className="headline text-lg story-link"
                          >
                            Semua {item.name}
                          </Link>
                          <span className="section-rule mt-2" aria-hidden />
                          {item.description && (
                            <p className="mt-3 text-sm leading-6 text-ink-muted">{item.description}</p>
                          )}
                          {item.children.length > 0 && (
                            <ul className="mt-4 space-y-2">
                              {item.children.map((child) => (
                                <li key={child.slug}>
                                  <NavigationMenuLink asChild>
                                    <Link
                                      href={`/${child.slug}`}
                                      className="text-sm text-ink-soft hover:text-brand"
                                    >
                                      {child.name}
                                    </Link>
                                  </NavigationMenuLink>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        {item.featured.length > 0 && (
                          <div className="grid grid-cols-3 gap-6 border-l border-line pl-8">
                            {item.featured.map((article) => (
                              <StoryCard key={article.id} article={article} variant="compact" />
                            ))}
                          </div>
                        )}
                      </div>
                    </NavigationMenuContent>
                  </>
                ) : (
                  <NavigationMenuLink asChild>
                    <Link href={`/${item.slug}`} className={navItemClass(active)}>
                      {item.name}
                      {active && <ActiveRule />}
                    </Link>
                  </NavigationMenuLink>
                )}
              </NavigationMenuItem>
            );
          })}
        </NavigationMenuList>
      </NavigationMenu>

      {/* Search dropdown */}
      {searchOpen && (
        <div className="border-b border-line bg-surface-muted">
          <div className="mx-auto max-w-3xl px-4 py-4">
            <SearchForm autoFocus onSubmitted={() => setSearchOpen(false)} />
          </div>
        </div>
      )}
    </header>
  );
}
