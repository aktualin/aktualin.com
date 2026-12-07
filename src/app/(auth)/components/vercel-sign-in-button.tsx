import type { AuthAudience } from "@/lib/auth/vercel";

// A plain link, not a form: the authorize route is a GET that redirects to
// Vercel with PKCE state stored in cookies.
export function VercelSignInButton({
  audience,
  next,
  label,
}: {
  audience: AuthAudience;
  next?: string | null;
  label?: string;
}) {
  const params = new URLSearchParams({ audience });
  if (next) params.set("next", next);

  return (
    <a
      href={`/api/auth/authorize?${params.toString()}`}
      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-surface transition hover:opacity-90"
    >
      <svg aria-hidden viewBox="0 0 76 65" className="size-4 fill-current">
        <path d="M37.527 0 75.055 65H0L37.527 0Z" />
      </svg>
      {label ?? "Masuk dengan Vercel"}
    </a>
  );
}
