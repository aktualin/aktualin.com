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
    <footer className="mt-12 border-t-4 border-brand bg-masthead text-white">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <nav aria-label="Kategori" className="border-b border-white/15 pb-8">
          <ul className="flex flex-wrap gap-x-6 gap-y-3">
            {navigation.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/${item.slug}`}
                  className="text-sm font-bold uppercase tracking-wide hover:text-brand"
                >
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="grid gap-8 py-8 sm:grid-cols-2 lg:grid-cols-4">
          {FOOTER_LINKS.map((column) => (
            <div key={column.heading}>
              <h3 className="text-sm font-bold uppercase tracking-wide text-white/60">
                {column.heading}
              </h3>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-white/90 hover:text-white hover:underline">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-white/60">Ikuti Kami</h3>
            <ul className="mt-3 flex flex-wrap gap-2">
              {SOCIALS.map((social) => (
                <li key={social}>
                  <span className="inline-block border border-white/25 px-3 py-1 text-xs text-white/80">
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
