"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Newspaper,
  Image as ImageIcon,
  FolderTree,
  Tags,
  Type,
  FileText,
  Link2,
  Users,
  ExternalLink,
  LibraryBig,
  Sparkles,
  Mail,
  Rss,
  TrendingUp,
  Globe,
} from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar, type SidebarNavGroup } from "@/components/app-sidebar";

const GROUPS: SidebarNavGroup[] = [
  {
    heading: "Redaksi",
    items: [
      { url: "/admin", title: "Dasbor", exact: true, icon: <LayoutDashboard /> },
      {
        url: "/admin/articles",
        title: "Artikel",
        icon: <Newspaper />,
        items: [
          { url: "/admin/articles", title: "Semua artikel" },
          { url: "/admin/articles/new", title: "Artikel baru", exact: true },
        ],
      },
      {
        url: "/admin/research",
        title: "Riset",
        icon: <LibraryBig />,
        items: [
          { url: "/admin/research", title: "Semua riset" },
          { url: "/admin/research/new", title: "Riset baru", exact: true },
        ],
      },
      { url: "/admin/media", title: "Media", icon: <ImageIcon /> },
      { url: "/admin/kandidat", title: "Kandidat Berita", icon: <Rss />, adminOnly: true },
      { url: "/admin/scrape", title: "Scrape Harian", icon: <Globe />, adminOnly: true },
    ],
  },
  {
    heading: "Taksonomi",
    items: [
      {
        url: "/admin/categories",
        title: "Kategori",
        icon: <FolderTree />,
        adminOnly: true,
        items: [
          { url: "/admin/categories", title: "Semua kategori" },
          { url: "/admin/categories/new", title: "Kategori baru", exact: true },
        ],
      },
      {
        url: "/admin/topics",
        title: "Topik",
        icon: <Tags />,
        adminOnly: true,
        items: [
          { url: "/admin/topics", title: "Semua topik" },
          { url: "/admin/topics/new", title: "Topik baru", exact: true },
        ],
      },
    ],
  },
  {
    heading: "Situs",
    items: [
      {
        url: "/admin/pages",
        title: "Halaman",
        icon: <FileText />,
        adminOnly: true,
        items: [
          { url: "/admin/pages", title: "Semua halaman" },
          { url: "/admin/pages/new", title: "Halaman baru", exact: true },
        ],
      },
      { url: "/admin/strings", title: "Teks Situs", icon: <Type />, adminOnly: true },
      { url: "/admin/links", title: "Tautan", icon: <Link2 />, adminOnly: true },
      { url: "/admin/newsletter", title: "Newsletter", icon: <Mail />, adminOnly: true },
      { url: "/admin/ekonomi", title: "Ekonomi", icon: <TrendingUp />, adminOnly: true },
      { url: "/admin/ai", title: "AI", icon: <Sparkles />, adminOnly: true },
      {
        url: "/admin/users",
        title: "Pengguna",
        icon: <Users />,
        adminOnly: true,
        items: [
          { url: "/admin/users", title: "Semua pengguna" },
          { url: "/admin/users/new", title: "Pengguna baru", exact: true },
        ],
      },
    ],
  },
];

function isUnder(pathname: string, url: string) {
  return pathname === url || pathname.startsWith(`${url}/`);
}

/** The nav entry the breadcrumb should name for the current path. */
function currentEntry(pathname: string) {
  const sections = GROUPS.flatMap((group) => group.items);
  const pages = sections.flatMap((section) => section.items ?? []);
  const longest = (entries: typeof sections) =>
    entries
      .filter((entry) => isUnder(pathname, entry.url))
      .sort((a, b) => b.url.length - a.url.length)[0];

  // A leaf marked exact wins outright; otherwise the enclosing section reads
  // better than the list link inside it (e.g. "Artikel" over "Semua artikel").
  return (
    pages.find((page) => page.exact && pathname === page.url) ??
    longest(sections) ??
    longest(pages)
  );
}

export function AdminShell({
  name,
  email,
  role,
  children,
}: {
  name: string;
  email: string;
  role: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const current = currentEntry(pathname);
  const showCurrent = Boolean(current && current.url !== "/admin");

  return (
    <SidebarProvider>
      <TooltipProvider delayDuration={0}>
        <AppSidebar
          groups={GROUPS}
          user={{ name, email, role }}
          isAdmin={role === "ADMIN"}
        />
        <SidebarInset>
          <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-surface/90 backdrop-blur-sm transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
            <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
              <SidebarTrigger className="-ml-1 shrink-0" />
              <Separator
                orientation="vertical"
                className="mr-2 data-vertical:h-4 data-vertical:self-auto"
              />
              <Breadcrumb className="min-w-0">
                <BreadcrumbList>
                  <BreadcrumbItem className="hidden md:block">
                    <BreadcrumbLink asChild>
                      <Link href="/admin">Panel Redaksi</Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  {showCurrent && (
                    <>
                      <BreadcrumbSeparator className="hidden md:block" />
                      <BreadcrumbItem>
                        <BreadcrumbPage className="truncate">
                          {current?.title}
                        </BreadcrumbPage>
                      </BreadcrumbItem>
                    </>
                  )}
                </BreadcrumbList>
              </Breadcrumb>
            </div>
            <Link
              href="/"
              target="_blank"
              className="flex shrink-0 items-center gap-1.5 px-4 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
            >
              Lihat situs
              <ExternalLink className="size-3.5" />
            </Link>
          </header>

          <div className="flex flex-1 flex-col bg-surface-muted">
            <div className="mx-auto w-full max-w-7xl px-4 py-8 lg:px-8">
              {children}
            </div>
          </div>
        </SidebarInset>
      </TooltipProvider>
    </SidebarProvider>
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
        {description && (
          <p className="mt-1 text-sm text-ink-muted">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}
