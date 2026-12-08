"use client"

import Link from "next/link"
import { NavMain, type NavMainItem } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

export type SidebarNavItem = NavMainItem & {
  /** Screens only an administrator may reach. */
  adminOnly?: boolean;
};

export interface SidebarNavGroup {
  heading: string;
  items: SidebarNavItem[];
}

export function AppSidebar({
  groups,
  user,
  isAdmin,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  groups: SidebarNavGroup[];
  user: { name: string; email: string; role: string };
  isAdmin: boolean;
}) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Aktualin Redaksi"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              asChild
            >
              <Link href="/admin">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-ink font-serif text-sm font-bold text-white">
                  A
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">
                    Aktualin<span className="text-brand">.</span>
                  </span>
                  <span className="truncate text-xs text-sidebar-foreground/70">
                    Redaksi
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => {
          const items = group.items.filter(
            (item) => !item.adminOnly || isAdmin
          );
          if (items.length === 0) return null;
          return <NavMain key={group.heading} label={group.heading} items={items} />;
        })}
      </SidebarContent>

      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
