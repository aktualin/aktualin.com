import Link from "next/link";
import { getStrings } from "@/lib/settings";

export async function SectionHeading({
  title,
  href,
}: {
  title: string;
  href?: string;
}) {
  const strings = await getStrings();

  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h2 className="headline text-xl sm:text-2xl">
          {href ? (
            <Link href={href} className="story-link">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        <span className="section-rule mt-2" aria-hidden />
      </div>
      {href && (
        <Link
          href={href}
          className="shrink-0 pb-0.5 text-sm font-semibold text-brand transition-colors hover:text-brand-dark"
        >
          {strings["nav.allPrefix"]} {title}
        </Link>
      )}
    </div>
  );
}
