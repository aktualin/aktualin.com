import Image from "next/image";
import Link from "next/link";
import type { ComponentType } from "react";
import {
  BellRing,
  HelpCircle,
  Mail,
  MessageCircle,
  MessageSquare,
} from "lucide-react";
import { NewsletterForm } from "@/app/components/newsletter-form";
import { WhatsAppIcon } from "@/components/icons/social-icons";
import type { NavigationItem } from "@/lib/content";
import { getLinkGroups, getStrings } from "@/lib/settings";
import { t } from "@/lib/strings";

// lucide-react no longer ships brand marks, so the two glyphs the footer needs
// are inlined here. Phase 10 owns the shared social icon set; this keeps the
// footer self-contained until then.
function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 2.89h-2.33v6.99A10 10 0 0 0 22 12Z" />
    </svg>
  );
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Evaluated once at module load, so it does not count as request-time data
// during prerendering (unlike calling new Date() inside the component).
const CURRENT_YEAR = new Date().getFullYear();
const CONTACT_EMAIL = "info@aktualin.com";

const SOCIAL_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  whatsapp: WhatsAppIcon,
  facebook: FacebookIcon,
  instagram: InstagramIcon,
  mail: Mail,
};

const ACTION_CARDS = [
  { href: "/halaman/faq", labelKey: "footer.faq", descKey: "footer.faqDesc", icon: HelpCircle },
  { href: "/halaman/kontak", labelKey: "footer.contact", descKey: "footer.contactDesc", icon: MessageSquare },
  { href: "#newsletter", labelKey: "footer.newsletter", descKey: "footer.newsletterDescShort", icon: BellRing },
] as const;

export async function SiteFooter(_props: { navigation: NavigationItem[] }) {
  const [strings, footerGroups, socialGroups] = await Promise.all([
    getStrings(),
    getLinkGroups("FOOTER"),
    getLinkGroups("SOCIAL"),
  ]);
  const socials = socialGroups.flatMap((group) => group.items);

  return (
    <footer className="mt-16 border-t-2 border-brand bg-surface text-ink">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Left: contact + the three action cards */}
          <div className="lg:col-span-4">
            <h2 className="font-serif text-xl font-bold tracking-tight text-ink">
              {strings["footer.getInTouch"]}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              {strings["footer.contactIntro"]}
            </p>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-brand transition-colors hover:text-brand-dark"
            >
              <Mail className="size-4" aria-hidden />
              {CONTACT_EMAIL}
            </a>

            <ul className="mt-5 grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
              {ACTION_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <li key={card.href}>
                    <Link
                      href={card.href}
                      className="group flex h-full items-start gap-3 rounded-xl border border-line bg-surface-muted/60 p-3 transition-colors hover:border-brand/40 hover:bg-brand-tint/40"
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ink group-hover:text-brand">
                          {strings[card.labelKey]}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                          {strings[card.descKey]}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Middle: editorial footer columns from the link editor */}
          <div className="lg:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
              {strings["footer.links"]}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
              {footerGroups.map((column) => (
                <div key={column.id}>
                  {column.heading && (
                    <h3 className="text-sm font-semibold text-ink">{column.heading}</h3>
                  )}
                  <ul className="mt-3 space-y-2">
                    {column.items.map((link) => (
                      <li key={link.id}>
                        <Link
                          href={link.href}
                          className="text-sm leading-snug text-ink-soft transition-colors hover:text-brand"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Right: newsletter card + social icons */}
          <div className="lg:col-span-4">
            <div
              id="newsletter"
              className="scroll-mt-24 rounded-2xl border border-line bg-surface-muted p-5"
            >
              <Image
                src="/logo.png"
                alt={strings["site.brand"]}
                width={140}
                height={140}
                className="h-10 w-auto"
              />
              <h2 className="mt-3 font-serif text-lg font-bold tracking-tight text-ink">
                {strings["footer.newsletterTitle"]}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                {strings["footer.newsletterDesc"]}
              </p>
              <NewsletterForm
                className="mt-4"
                emailPlaceholder={strings["newsletter.emailPlaceholder"]}
                submitLabel={strings["footer.subscribe"]}
                pendingLabel={strings["newsletter.pending"]}
                note={strings["footer.newsletterNote"]}
              />
            </div>

            {socials.length > 0 && (
              <div className="mt-5">
                <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {strings["footer.follow"]}
                </h2>
                <ul className="mt-3 flex flex-wrap items-center gap-2">
                  {socials.map((social) => {
                    const Icon = SOCIAL_ICONS[social.icon ?? ""] ?? MessageCircle;
                    return (
                      <li key={social.id}>
                        <a
                          href={social.href}
                          aria-label={social.label}
                          {...(social.isExternal
                            ? { target: "_blank", rel: "noopener noreferrer" }
                            : {})}
                          className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-ink-soft transition-colors hover:border-brand hover:text-brand"
                        >
                          <Icon className="size-4" aria-hidden />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-line bg-surface-muted/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-xs text-ink-muted md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <Image
              src="/logo.png"
              alt={strings["site.brand"]}
              width={96}
              height={96}
              className="h-8 w-auto shrink-0"
            />
            <div className="leading-relaxed">
              <p className="font-semibold text-ink-soft">{strings["footer.company"]}</p>
              <p>{strings["footer.address"]}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2 md:items-end">
            <nav aria-label="Legal">
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                <li>
                  <Link href="/halaman/syarat-ketentuan" className="hover:text-brand">
                    {strings["footer.terms"]}
                  </Link>
                </li>
                <li>
                  <Link href="/halaman/kebijakan-privasi" className="hover:text-brand">
                    {strings["footer.privacy"]}
                  </Link>
                </li>
              </ul>
            </nav>
            <p>{t(strings, "site.copyright", { year: CURRENT_YEAR })}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
