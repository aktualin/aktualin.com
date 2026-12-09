"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { BellIcon, ChevronDownIcon, LayoutDashboardIcon, LogOutIcon, UserRoundIcon } from "lucide-react";
import type { NavigationItem } from "@/lib/content";
import type { LinkItemView } from "@/lib/settings";
import type { Strings } from "@/lib/strings";
import { signOutAction } from "@/lib/auth/actions";
import { StoryCard, type StoryCardLabels } from "@/app/components/story-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

function AktualinLogo({ brand, homeLabel }: { brand: string; homeLabel: string }) {
  return (
    <Link href="/" aria-label={`${brand} — ${homeLabel}`} className="flex items-center">
      <span aria-hidden="true" className="relative block h-12 w-20 overflow-hidden">
        <Image
          src="/logo.png"
          alt=""
          width={120}
          height={120}
          className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
        />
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
  strings,
  onSubmitted,
  autoFocus = false,
  inline = false,
}: {
  strings: Strings;
  onSubmitted?: () => void;
  autoFocus?: boolean;
  inline?: boolean;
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
    <form
      onSubmit={handleSubmit}
      role="search"
      className={`flex w-full items-center ${inline ? "min-w-0 max-w-16 sm:max-w-48" : ""}`}
    >
      <input
        type="search"
        name="q"
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => setValue(event.target.value)}
        placeholder={strings["nav.searchPlaceholder"]}
        aria-label={strings["nav.search"]}
        className={`h-11 w-full border border-line-strong text-sm outline-none focus:border-ink ${
          inline ? "min-w-0 rounded-lg px-2 sm:px-3" : "rounded-l-lg px-4"
        }`}
      />
      {!inline && (
        <button
          type="submit"
          className="h-11 shrink-0 rounded-r-lg bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
        >
          {strings["nav.search"]}
        </button>
      )}
    </form>
  );
}

type AccountInfo = { name: string; email: string; isStaff: boolean };

// Account identity lives in a cookie, and reading it during render would opt
// every public page out of the cache. Fetch it after hydration instead. The
// site header is only mounted under the public layout, so a fresh mount after
// signing in is enough; explicit sign-out clears the state below.
function useAccount() {
  const [account, setAccount] = useState<AccountInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account", { cache: "no-store", headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : { account: null }))
      .then((data: { account?: AccountInfo | null }) => {
        if (!cancelled) setAccount(data.account ?? null);
      })
      .catch(() => {
        if (!cancelled) setAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return [account, setAccount] as const;
}

function accountInitial(account: AccountInfo) {
  const source = account.name?.trim() || account.email;
  return source.charAt(0).toUpperCase();
}

export function SiteHeader({
  navigation,
  strings,
  utilityLinks,
}: {
  navigation: NavigationItem[];
  strings: Strings;
  utilityLinks: LinkItemView[];
}) {
  const pathname = usePathname();
  const labels: StoryCardLabels = {
    live: strings["badge.live"],
    breaking: strings["badge.breaking"],
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [account, setAccount] = useAccount();
  const [signingOut, startSignOut] = useTransition();

  function handleSignOut() {
    setAccount(null);
    startSignOut(async () => {
      await signOutAction();
    });
  }
  // Active-nav styling depends on usePathname. In the PPR static shell the
  // header is prerendered without a concrete pathname, so server HTML says
  // "inactive" while the first client render says "active" on `/` — a React
  // #418 hydration mismatch. Gate it on mount: the first client render then
  // matches the server (inactive), and the effect applies the real state.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close the overlays whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  const isActive = (slug: string) =>
    mounted && (pathname === `/${slug}` || pathname.startsWith(`/${slug}/`));

  return (
    <header className="sticky top-0 z-40 bg-surface">
      {/* Masthead — logo left, wordmark centred, search right. */}
      <div className="border-b border-line bg-surface">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-4 sm:h-20">
          <div className="-ml-2 flex min-w-0 items-center gap-1">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Buka menu"
                  className="flex h-10 w-10 items-center justify-center rounded-md text-ink transition-colors hover:bg-surface-muted"
                >
                  <span className="relative block h-4 w-5">
                    <span className="absolute left-0 top-0 h-0.5 w-full bg-ink" />
                    <span className="absolute left-0 top-[7px] h-0.5 w-full bg-ink" />
                    <span className="absolute left-0 top-[14px] h-0.5 w-full bg-ink" />
                  </span>
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="bg-surface text-ink">
                <SheetHeader>
                  <SheetTitle className="text-left">
                    <span className="font-serif text-xl font-bold">
                      {strings["site.brand"]}
                      <span className="text-brand">.</span>
                    </span>
                  </SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">
                  <SearchForm strings={strings} onSubmitted={() => setMenuOpen(false)} />
                  <ul className="mt-4">
                    <li className="border-b border-line">
                      <Link href="/" className="block py-3 text-sm font-bold">
                        {strings["nav.home"]}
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
                    {utilityLinks.map((link) => (
                      <li key={link.id}>
                        <Link href={link.href} className="block py-3 text-sm font-bold">
                          {link.label}
                        </Link>
                      </li>
                    ))}
                    <li className="border-t border-line pt-2">
                      {account ? (
                        <div className="py-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">
                            Masuk sebagai
                          </p>
                          <p className="mt-1 truncate text-sm font-bold">{account.email}</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Link
                              href={account.isStaff ? "/admin" : "/users"}
                              className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-surface-muted"
                            >
                              {account.isStaff ? "Panel redaksi" : "Akun saya"}
                            </Link>
                            <button
                              type="button"
                              onClick={handleSignOut}
                              disabled={signingOut}
                              className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-surface-muted disabled:opacity-50"
                            >
                              {signingOut ? "Keluar…" : "Keluar"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <Link href="/users/signin" className="block py-3 text-sm font-bold">
                          Masuk
                        </Link>
                      )}
                    </li>
                  </ul>
                </div>
              </SheetContent>
            </Sheet>

            <AktualinLogo brand={strings["site.brand"]} homeLabel={strings["nav.home"]} />
          </div>

          <span className="whitespace-nowrap font-serif text-xl font-bold leading-none tracking-tight text-ink sm:text-2xl">
            {strings["site.brand"]}
            <span className="text-brand">.</span>
          </span>

          <div className="flex min-w-0 items-center justify-end gap-2">
            {searchOpen && (
              <SearchForm
                strings={strings}
                autoFocus
                inline
                onSubmitted={() => setSearchOpen(false)}
              />
            )}
            <button
              type="button"
              onClick={() => setSearchOpen((open) => !open)}
              aria-expanded={searchOpen}
              aria-label={searchOpen ? "Tutup pencarian" : strings["nav.search"]}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink transition-colors hover:bg-surface-muted"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
            {account ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Akun ${account.email}`}
                    className="flex h-10 min-w-0 items-center gap-2 rounded-md px-1.5 text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span
                      aria-hidden
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white"
                    >
                      {accountInitial(account)}
                    </span>
                    <span className="hidden max-w-40 truncate text-sm font-semibold md:block">
                      {account.email}
                    </span>
                    <ChevronDownIcon className="hidden size-4 shrink-0 text-ink-muted md:block" aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuLabel className="flex flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold text-ink">{account.name}</span>
                    <span className="break-all text-xs font-normal text-ink-muted">{account.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {account.isStaff ? (
                    <DropdownMenuItem asChild>
                      <Link href="/admin" className="flex w-full items-center gap-2">
                        <LayoutDashboardIcon aria-hidden />
                        Panel redaksi
                      </Link>
                    </DropdownMenuItem>
                  ) : (
                    <>
                      <DropdownMenuItem asChild>
                        <Link href="/users" className="flex w-full items-center gap-2">
                          <UserRoundIcon aria-hidden />
                          Akun saya
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/users#notifikasi" className="flex w-full items-center gap-2">
                          <BellIcon aria-hidden />
                          Notifikasi email
                        </Link>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={signingOut}
                    onSelect={handleSignOut}
                  >
                    <LogOutIcon aria-hidden />
                    {signingOut ? "Keluar…" : "Keluar"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                href="/users/signin"
                aria-label="Masuk akun"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink transition-colors hover:bg-surface-muted"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M20 21a8 8 0 0 0-16 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
                </svg>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Primary navigation (desktop) — sections with children open a mega panel */}
      <div className="hidden border-b border-line bg-surface lg:block">
        <NavigationMenu
          aria-label="Kategori utama"
          delayDuration={120}
          className="mx-auto w-full max-w-7xl justify-center px-4"
        >
          <NavigationMenuList className="justify-center gap-1">
            <NavigationMenuItem>
              <NavigationMenuLink asChild>
                <Link href="/" className={navItemClass(mounted && pathname === "/")}>
                  {strings["nav.home"]}
                  {mounted && pathname === "/" && <ActiveRule />}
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
                              {strings["nav.allPrefix"]} {item.name}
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
                                <StoryCard
                                  key={article.id}
                                  article={article}
                                  labels={labels}
                                  variant="compact"
                                />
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
      </div>

      {/* Secondary strip — utility links, mirroring the slim row under BBC's nav. */}
      {utilityLinks.length > 0 && (
        <div className="hidden border-b border-line bg-surface sm:block">
          <div className="mx-auto flex h-10 max-w-6xl items-center justify-center gap-4 px-4 text-sm text-ink-soft">
            {utilityLinks.map((link, index) => (
              <div key={link.id} className="flex items-center gap-4">
                {index > 0 && <span aria-hidden className="h-4 w-px bg-line-strong" />}
                <Link href={link.href} className="font-semibold transition-colors hover:text-brand">
                  {link.label}
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

    </header>
  );
}
