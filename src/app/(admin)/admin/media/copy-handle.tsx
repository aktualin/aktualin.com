"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyHandle({
  handle,
  text,
  label,
}: {
  handle: string;
  /** Value copied to the clipboard; defaults to the bare handle. */
  text?: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const value = text ?? handle;

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      title={value}
      onClick={async () => {
        await navigator.clipboard?.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Tersalin" : (label ?? "Salin handle")}
    </Button>
  );
}
