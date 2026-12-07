"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

// Reads one-shot flags off the URL (?saved=1, ?error=code) that Server Actions
// set on redirect, shows a toast, then strips the flag so a refresh is silent.
const ERROR_MESSAGES: Record<string, string> = {
  handle: "Handle sudah dipakai media lain.",
  inuse: "Masih dipakai artikel, tidak bisa dihapus.",
  children: "Hapus sub-itemnya dulu.",
  self: "Tidak bisa menghapus akun sendiri.",
  lastadmin: "Ini satu-satunya admin aktif.",
  deactivated: "Punya artikel — dinonaktifkan, bukan dihapus.",
};

export function FlashToasts() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const shown = useRef<string | null>(null);

  useEffect(() => {
    const saved = params.get("saved");
    const error = params.get("error");
    const key = `${pathname}?saved=${saved}&error=${error}`;
    if (shown.current === key) return;

    if (saved) {
      toast.success("Tersimpan.");
      shown.current = key;
    } else if (error) {
      toast.error(ERROR_MESSAGES[error] ?? "Terjadi kesalahan.");
      shown.current = key;
    } else {
      return;
    }

    const next = new URLSearchParams(params);
    next.delete("saved");
    next.delete("error");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  return null;
}
