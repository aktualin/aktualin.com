"use client";

import { useActionState } from "react";
import { Loader2, Send } from "lucide-react";
import { subscribeAction } from "@/app/(site)/newsletter/actions";
import { cn } from "@/lib/utils";

const initialState = { status: "idle" as const, message: "" };

export function NewsletterForm({
  emailPlaceholder,
  submitLabel,
  pendingLabel,
  note,
  className,
}: {
  emailPlaceholder: string;
  submitLabel: string;
  pendingLabel: string;
  note?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(subscribeAction, initialState);

  return (
    <div className={cn("space-y-2", className)}>
      <form action={formAction} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">
          {emailPlaceholder}
        </label>
        <input
          id="newsletter-email"
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder={emailPlaceholder}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
        {/* Honeypot: hidden from readers, still reachable by form-filling bots. */}
        <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
          <label htmlFor="newsletter-website">Website</label>
          <input
            id="newsletter-website"
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark disabled:pointer-events-none disabled:opacity-60"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {pending ? pendingLabel : submitLabel}
        </button>
      </form>

      {note && <p className="text-xs leading-relaxed text-ink-muted">{note}</p>}

      <div aria-live="polite" role="status">
        {state.message && (
          <p
            className={cn(
              "text-xs font-medium",
              state.status === "success" && "text-emerald-700",
              state.status === "info" && "text-ink-soft",
              state.status === "error" && "text-red-600",
            )}
          >
            {state.message}
          </p>
        )}
      </div>
    </div>
  );
}
