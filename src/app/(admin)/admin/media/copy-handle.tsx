"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyHandle({ handle }: { handle: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard?.writeText(handle);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Tersalin" : "Salin handle"}
    </Button>
  );
}
