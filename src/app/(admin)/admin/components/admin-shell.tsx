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
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          active
                            ? "bg-brand/10 text-brand"
                            : "text-ink-soft hover:bg-surface-muted hover:text-ink"
                        }`}
                        aria-current={active ? "page" : undefined}
                      >
                        <Icon className="size-4 shrink-0" />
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

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
            {initials(name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <p className="truncate text-xs text-ink-muted">{ROLE_LABEL[role] ?? role}</p>
          </div>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="flex-1 justify-start gap-2 text-ink-soft">
            <Link href="/" target="_blank">
              <ExternalLink className="size-4" />
              Lihat situs
            </Link>
          </Button>
          <form action={logoutAction}>
            <Button type="submit" variant="ghost" size="sm" className="gap-2 text-ink-soft" title="Keluar">
              <LogOut className="size-4" />
              Keluar
            </Button>
          </form>
        </div>
      </div>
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
        <main className="mx-auto max-w-5xl px-4 py-8 lg:px-8">{children}</main>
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
