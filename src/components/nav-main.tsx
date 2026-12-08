"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { ChevronRightIcon } from "lucide-react"

export interface NavMainLink {
  title: string
  url: string
  /** Match the path on its own instead of treating it as a prefix. */
  exact?: boolean
}

export interface NavMainItem extends NavMainLink {
  icon?: React.ReactNode
  items?: NavMainLink[]
}

function isCurrent(pathname: string, link: NavMainLink) {
  if (link.exact) return pathname === link.url
  return pathname === link.url || pathname.startsWith(`${link.url}/`)
}

/** Only the deepest matching sub-link lights up, never two at once. */
function currentLink(pathname: string, links: NavMainLink[]) {
  return links
    .filter((link) => isCurrent(pathname, link))
    .sort((a, b) => b.url.length - a.url.length)[0]
}

function NavAccordionItem({ item }: { item: NavMainItem }) {
  const pathname = usePathname()
  const active = isCurrent(pathname, item)
  const [open, setOpen] = React.useState(active)

  // The block seeds the accordion with `defaultOpen`, but that only reads on
  // first render — following a link into another section would leave its
  // group shut. Open it whenever it becomes the current one instead.
  React.useEffect(() => {
    if (active) setOpen(true)
  }, [active])

  const children = item.items ?? []
  const activeChild = currentLink(pathname, children)

  return (
    <Collapsible
      asChild
      open={open}
      onOpenChange={setOpen}
      className="group/collapsible"
    >
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={item.title} isActive={active}>
            {item.icon}
            <span>{item.title}</span>
            <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {children.map((child) => (
              <SidebarMenuSubItem key={child.url}>
                <SidebarMenuSubButton
                  asChild
                  isActive={activeChild?.url === child.url}
                >
                  <Link href={child.url}>
                    <span>{child.title}</span>
                  </Link>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

export function NavMain({
  label,
  items,
}: {
  label?: string
  items: NavMainItem[]
}) {
  const pathname = usePathname()

  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarMenu>
        {items.map((item) =>
          item.items?.length ? (
            <NavAccordionItem key={item.url} item={item} />
          ) : (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton
                asChild
                tooltip={item.title}
                isActive={isCurrent(pathname, item)}
              >
                <Link href={item.url}>
                  {item.icon}
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )
        )}
      </SidebarMenu>
    </SidebarGroup>
  )
}
