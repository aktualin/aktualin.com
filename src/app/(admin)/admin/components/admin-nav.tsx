"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/(admin)/admin/actions";

const ITEMS = [
  { href: "/admin", label: "Artikel", exact: true },
  { href: "/admin/media", label: "Media" },
  { href: "/admin/strings", label: "Teks Situs" },
  { href: "/admin/links", label: "Tautan" },
];

export function AdminNav({ name, role }: { name: string; role: string }) {
  const pathname = usePathname();

  return (
    <header className="border-b border-line bg-masthead text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/admin" className="font-serif text-lg font-bold">
          Aktualin<span className="text-brand">.</span>
          <span className="ml-2 font-sans text-xs font-medium uppercase tracking-wider text-white/60">
            Panel
          </span>
        </Link>

        <nav aria-label="Panel redaksi" className="flex flex-1 flex-wrap items-center gap-1">
          {ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                  active ? "bg-white/15 text-white" : "text-white/75 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 text-sm">
          <span className="text-white/70">
            {name} <span className="text-white/40">· {role}</span>
          </span>
          <Link href="/" className="text-white/70 hover:text-white">
            Lihat situs
          </Link>
          <form action={logoutAction}>
            <Button type="submit" size="sm" variant="secondary">
              Keluar
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
