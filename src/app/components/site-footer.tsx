import Link from "next/link";
import type { NavigationItem } from "@/lib/content";
import { getLinkGroups, getStrings } from "@/lib/settings";
import { t } from "@/lib/strings";

// Evaluated once at module load, so it does not count as request-time data
// during prerendering (unlike calling new Date() inside the component).
const CURRENT_YEAR = new Date().getFullYear();

export async function SiteFooter({ navigation }: { navigation: NavigationItem[] }) {
  const [strings, footerGroups, socialGroups] = await Promise.all([
    getStrings(),
    getLinkGroups("FOOTER"),
    getLinkGroups("SOCIAL"),
  ]);
  const socials = socialGroups.flatMap((group) => group.items);

  return (
    <footer className="mt-16 border-t-2 border-brand bg-masthead text-white">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-8">
          <Link href="/" className="font-serif text-2xl font-bold tracking-tight">
            {strings["site.brand"]}
            <span className="text-brand">.</span>
          </Link>
          <nav aria-label="Kategori">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {navigation.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/${item.slug}`}
                    className="text-sm font-medium text-white/80 transition-colors hover:text-white"
                  >
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="grid gap-8 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {footerGroups.map((column) => (
            <div key={column.id}>
              {column.heading && (
                <h3 className="text-sm font-semibold text-white/55">{column.heading}</h3>
              )}
              <ul className="mt-3 space-y-2">
                {column.items.map((link) => (
                  <li key={link.id}>
                    <Link
                      href={link.href}
                      className="text-sm text-white/85 transition-colors hover:text-white"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {socials.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white/55">
                {strings["footer.follow"]}
              </h3>
              <ul className="mt-3 space-y-2">
                {socials.map((social) => (
                  <li key={social.id}>
                    <a
                      href={social.href}
                      {...(social.isExternal
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                      className="text-sm text-white/85 transition-colors hover:text-white"
                    >
                      {social.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="border-t border-white/15 pt-6 text-xs text-white/60">
          <p>{t(strings, "site.copyright", { year: CURRENT_YEAR })}</p>
          <p className="mt-2">{strings["site.tagline"]}</p>
        </div>
      </div>
    </footer>
  );
}
