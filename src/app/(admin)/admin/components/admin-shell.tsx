"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Newspaper,
  Image as ImageIcon,
  FolderTree,
  Tags,
  Type,
  Link2,
  Users,
  ExternalLink,
  LogOut,
  Menu,
  X,
  ChevronDown,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logoutAction } from "@/app/(admin)/admin/actions";

type Role = "ADMIN" | "WRITER" | "REVIEWER" | string;

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  adminOnly?: boolean;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    heading: "Redaksi",
    items: [
      { href: "/admin", label: "Dasbor", icon: LayoutDashboard, exact: true },
      { href: "/admin/articles", label: "Artikel", icon: Newspaper },
      { href: "/admin/media", label: "Media", icon: ImageIcon },
    ],
  },
  {
    heading: "Taksonomi",
    items: [
      { href: "/admin/categories", label: "Kategori", icon: FolderTree, adminOnly: true },
      { href: "/admin/topics", label: "Topik", icon: Tags, adminOnly: true },
    ],
  },
  {
    heading: "Situs",
    items: [
      { href: "/admin/strings", label: "Teks Situs", icon: Type, adminOnly: true },
      { href: "/admin/links", label: "Tautan", icon: Link2, adminOnly: true },
      { href: "/admin/users", label: "Pengguna", icon: Users, adminOnly: true },
    ],
  },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Administrator",
  WRITER: "Penulis",
  REVIEWER: "Peninjau",
  CUSTOMER: "Pembaca",
};

export function AdminShell({
  name,
  email,
  role,
  children,
}: {
  name: string;
  email: string;
  role: Role;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isAdmin = role === "ADMIN";

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const allItems = GROUPS.flatMap((g) => g.items);
  const current =
    allItems.find((item) => item.exact && pathname === item.href) ??
    allItems
      .filter((item) => !item.exact && pathname.startsWith(item.href))
      .sort((a, b) => b.href.length - a.href.length)[0];

  const userMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-muted"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">
            {initials(name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{name}</span>
            <span className="block truncate text-xs text-ink-muted">{ROLE_LABEL[role] ?? role}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-ink-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-56">
        <div className="px-2 py-1.5">
          <p className="truncate text-sm font-medium text-ink">{name}</p>
          <p className="truncate text-xs text-ink-muted">{email}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/" target="_blank" className="gap-2">
            <ExternalLink className="size-4" />
            Lihat situs
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={logoutAction}>
          <DropdownMenuItem asChild variant="destructive">
            <button type="submit" className="w-full gap-2">
              <LogOut className="size-4" />
              Keluar
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-5">
        <Link href="/admin" className="font-serif text-xl font-bold text-ink">
          Aktualin<span className="text-brand">.</span>
          <span className="ml-2 align-middle text-[0.65rem] font-sans font-semibold uppercase tracking-[0.18em] text-ink-muted">
            Redaksi
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-ink-muted lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="size-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {GROUPS.map((group) => {
          const items = group.items.filter((item) => !item.adminOnly || isAdmin);
          if (items.length === 0) return null;
          return (
            <div key={group.heading}>
              <p className="px-3 pb-1.5 text-[0.7rem] font-semibold uppercase tracking-wider text-ink-muted">
                {group.heading}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active = isActive(item);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={`relative flex items-center gap-3 rounded-lg py-2 pr-3 pl-3 text-sm font-medium transition-colors ${
                          active
                            ? "bg-brand/[0.06] text-brand"
                            : "text-ink-soft hover:bg-surface-muted hover:text-ink"
                        }`}
                        aria-current={active ? "page" : undefined}
                      >
                        {active && (
                          <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-brand" aria-hidden />
                        )}
                        <Icon className={`size-4 shrink-0 ${active ? "text-brand" : "text-ink-muted"}`} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line p-3">{userMenu}</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Buka menu">
          <Menu className="size-6 text-ink" />
        </button>
        <Link href="/admin" className="font-serif text-lg font-bold text-ink">
          Aktualin<span className="text-brand">.</span>
        </Link>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/40"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-line bg-surface">
            {sidebar}
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-line bg-surface lg:block">
        {sidebar}
      </aside>

      <div className="lg:pl-64">
        {/* Desktop topbar: breadcrumb only, the page itself owns title/actions. */}
        <div className="sticky top-0 z-20 hidden h-14 items-center border-b border-line bg-surface/90 px-8 backdrop-blur-sm lg:flex">
          <nav className="flex items-center gap-2 text-sm text-ink-muted" aria-label="Breadcrumb">
            <span>Panel Redaksi</span>
            {current && current.href !== "/admin" && (
              <>
                <span aria-hidden>/</span>
                <span className="font-medium text-ink">{current.label}</span>
              </>
            )}
          </nav>
          <Link
            href="/"
            target="_blank"
            className="ml-auto flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
          >
            Lihat situs
            <ExternalLink className="size-3.5" />
          </Link>
        </div>

        <main className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

// Shared page header so every admin screen reads the same way.
export function AdminHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
