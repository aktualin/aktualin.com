import Link from "next/link";

export function SectionHeading({
  title,
  href,
}: {
  title: string;
  href?: string;
}) {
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
          Semua {title}
        </Link>
      )}
    </div>
  );
}
