"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createDraftAction,
  rejectCandidateAction,
  restoreCandidateAction,
  verifyCandidateAction,
  type KandidatActionResult,
} from "./actions";

export function KandidatActions({
  id,
  status,
  hasArticle,
  articleSlug,
}: {
  id: string;
  status: string;
  hasArticle: boolean;
  articleSlug: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<KandidatActionResult | null>(null);

  function run(action: (id: string) => Promise<KandidatActionResult>) {
    startTransition(async () => {
      const result = await action(id);
      setFeedback(result);
      router.refresh();
    });
  }

  const rejected = status === "REJECTED";

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {hasArticle ? (
          <a
            href={`/admin/articles/${articleSlug ?? ""}`}
            className="inline-flex h-8 items-center rounded-md border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Buka draft
          </a>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending || rejected}
              onClick={() => run(verifyCandidateAction)}
            >
              <CheckCircle2 className="size-3.5" /> Verifikasi
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={pending || rejected}
              onClick={() => run(createDraftAction)}
            >
              <Sparkles className="size-3.5" /> Buat draft AI
            </Button>
          </>
        )}
        {rejected ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(restoreCandidateAction)}
          >
            <RotateCcw className="size-3.5" /> Pulihkan
          </Button>
        ) : (
          !hasArticle && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(rejectCandidateAction)}
            >
              <XCircle className="size-3.5" /> Tolak
            </Button>
          )
        )}
      </div>
      {feedback && (
        <p
          role={feedback.ok ? "status" : "alert"}
          className={`text-xs ${feedback.ok ? "text-ink-muted" : "font-medium text-brand"}`}
        >
          {feedback.message}
        </p>
      )}
    </div>
  );
}
