import Link from "next/link";

export function SectionHeading({
  title,
  href,
}: {
  title: string;
  href?: string;
}) {
  const inner = (
    <span className="relative inline-flex items-center">
      <span className="absolute -left-3 top-0 h-full w-1 bg-brand" aria-hidden />
      {title}
    </span>
  );

  return (
    <div className="mb-4 flex items-end justify-between border-b-2 border-ink pb-2">
      <h2 className="headline pl-3 text-xl sm:text-2xl">
        {href ? (
          <Link href={href} className="hover:text-brand">
            {inner}
          </Link>
        ) : (
          inner
        )}
      </h2>
      {href && (
        <Link
          href={href}
          className="shrink-0 text-sm font-semibold text-brand hover:underline"
        >
          Selengkapnya
        </Link>
      )}
    </div>
  );
}
