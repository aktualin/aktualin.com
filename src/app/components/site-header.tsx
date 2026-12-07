"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { NavigationItem } from "@/lib/content";

function AktualinLogo() {
  return (
    <Link href="/" aria-label="Aktualin — Beranda" className="flex items-center">
      <span className="font-serif text-2xl font-bold leading-none tracking-tight text-white sm:text-[1.6rem]">
        Aktualin<span className="text-brand">.</span>
      </span>
    </Link>
  );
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
  const detailsRefs = useRef<Record<string, HTMLDetailsElement | null>>({});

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
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="Buka menu"
            className="flex h-9 w-9 items-center justify-center lg:hidden"
          >
            <span className="relative block h-4 w-5">
              <span className="absolute left-0 top-0 h-0.5 w-full bg-white" />
              <span className="absolute left-0 top-[7px] h-0.5 w-full bg-white" />
              <span className="absolute left-0 top-[14px] h-0.5 w-full bg-white" />
            </span>
          </button>

          <AktualinLogo />

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/topik/masa-depan"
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

      {/* Primary navigation (desktop) */}
      <nav aria-label="Kategori utama" className="hidden border-b border-line bg-surface lg:block">
        <ul className="mx-auto flex max-w-6xl items-stretch gap-1 px-4">
          <li>
            <Link
              href="/"
              className={`relative flex h-12 items-center px-3 text-sm font-semibold transition-colors ${
                pathname === "/" ? "text-brand" : "text-ink-soft hover:text-ink"
              }`}
            >
              Beranda
              {pathname === "/" && (
                <span aria-hidden className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-brand" />
              )}
            </Link>
          </li>
          {navigation.map((item) => {
            const active = isActive(item.slug);
            return (
              <li
                key={item.slug}
                className="group relative"
                onMouseLeave={() => {
                  const node = detailsRefs.current[item.slug];
                  if (node) node.open = false;
                }}
              >
                {item.children.length > 0 ? (
                  <details ref={(node) => { detailsRefs.current[item.slug] = node; }} className="h-full">
                    <summary
                      className={`relative flex h-12 cursor-pointer list-none items-center px-3 text-sm font-semibold transition-colors ${
                        active ? "text-brand" : "text-ink-soft hover:text-ink"
                      }`}
                    >
                      {item.name}
                      {active && (
                        <span aria-hidden className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-brand" />
                      )}
                    </summary>
                    <ul className="absolute left-0 top-full z-50 min-w-[210px] overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg shadow-ink/5">
                      <li>
                        <Link
                          href={`/${item.slug}`}
                          className="block px-4 py-2 text-sm font-semibold hover:bg-surface-muted hover:text-brand"
                        >
                          Semua {item.name}
                        </Link>
                      </li>
                      {item.children.map((child) => (
                        <li key={child.slug}>
                          <Link
                            href={`/${child.slug}`}
                            className="block px-4 py-2 text-sm text-ink-soft hover:bg-surface-muted hover:text-brand"
                          >
                            {child.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : (
                  <Link
                    href={`/${item.slug}`}
                    className={`relative flex h-12 items-center px-3 text-sm font-semibold transition-colors ${
                      active ? "text-brand" : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    {item.name}
                    {active && (
                      <span aria-hidden className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-brand" />
                    )}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Search dropdown */}
      {searchOpen && (
        <div className="border-b border-line bg-surface-muted">
          <div className="mx-auto max-w-3xl px-4 py-4">
            <SearchForm autoFocus onSubmitted={() => setSearchOpen(false)} />
          </div>
        </div>
      )}

      {/* Mobile menu */}
      {menuOpen && (
        <div className="border-b border-line bg-surface lg:hidden">
          <div className="mx-auto max-w-6xl px-4 py-4">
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
            </ul>
          </div>
        </div>
      )}
    </header>
  );
}
