import Link from "next/link";
import type { NavigationItem } from "@/lib/content";

const FOOTER_LINKS = [
  {
    heading: "Tentang Aktualin",
    links: [
      { label: "Tentang Kami", href: "/" },
      { label: "Redaksi", href: "/" },
      { label: "Pedoman Media Siber", href: "/" },
      { label: "Karier", href: "/" },
    ],
  },
  {
    heading: "Bantuan",
    links: [
      { label: "Kontak", href: "/" },
      { label: "Kirim Tip Berita", href: "/" },
      { label: "Pasang Iklan", href: "/" },
      { label: "Berlangganan", href: "/" },
    ],
  },
  {
    heading: "Ketentuan",
    links: [
      { label: "Kebijakan Privasi", href: "/" },
      { label: "Syarat & Ketentuan", href: "/" },
      { label: "Kebijakan Kuki", href: "/" },
      { label: "Hak Jawab", href: "/" },
    ],
  },
];

const SOCIALS = ["Facebook", "X", "Instagram", "YouTube", "WhatsApp"];

// Evaluated once at module load, so it does not count as request-time data
// during prerendering (unlike calling new Date() inside the component).
const CURRENT_YEAR = new Date().getFullYear();

export function SiteFooter({ navigation }: { navigation: NavigationItem[] }) {
  return (
    <footer className="mt-16 border-t-2 border-brand bg-masthead text-white">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-8">
          <Link href="/" className="font-serif text-2xl font-bold tracking-tight">
            Aktualin<span className="text-brand">.</span>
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
          {FOOTER_LINKS.map((column) => (
            <div key={column.heading}>
              <h3 className="text-sm font-semibold text-white/55">
                {column.heading}
              </h3>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-white/85 transition-colors hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className="text-sm font-semibold text-white/55">Ikuti Kami</h3>
            <ul className="mt-3 space-y-2">
              {SOCIALS.map((social) => (
                <li key={social}>
                  <span className="text-sm text-white/85 transition-colors hover:text-white">
                    {social}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/15 pt-6 text-xs text-white/60">
          <p>
            © {CURRENT_YEAR} Aktualin Media. Seluruh materi di situs ini adalah
            konten contoh untuk keperluan pengembangan.
          </p>
          <p className="mt-2">
            Aktualin hadir untuk menyajikan berita yang jelas, berimbang, dan tepercaya.
          </p>
        </div>
      </div>
    </footer>
  );
}
