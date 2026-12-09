"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MAX_IMAGE_MB = 10;
const MAX_VIDEO_MB = 200;
const MAX_FILE_MB = 25;

const FILE_ACCEPT = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
  "application/zip",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
].join(",");

type Status = { tone: "idle" | "busy" | "error" | "ok"; message: string };

const idle: Status = { tone: "idle", message: "" };

function videoDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) ? Math.round(video.duration * 1000) : undefined);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    video.src = url;
  });
}

export function MediaUploader() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>(idle);
  const [busy, setBusy] = useState(false);

  async function uploadImage(file: File) {
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/admin/uploads", { method: "POST", body });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error ?? "Unggahan gagal.");
    return payload.data as { handle: string };
  }

  async function uploadFile(file: File) {
    const body = new FormData();
    body.set("file", file);
    body.set("kind", "FILE");
    const response = await fetch("/api/admin/uploads", { method: "POST", body });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error ?? "Unggahan berkas gagal.");
    return payload.data as { handle: string };
  }

  async function uploadVideo(file: File) {
    const presign = await fetch("/api/admin/uploads/presign", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type,
        byteSize: file.size,
      }),
    });
    const presigned = await presign.json().catch(() => ({}));
    if (!presign.ok) throw new Error(presigned.error ?? "Tidak bisa menyiapkan unggahan.");

    const put = await fetch(presigned.uploadUrl, {
      method: "PUT",
      headers: { "content-type": file.type },
      body: file,
    });
    if (!put.ok) throw new Error("Unggahan ke penyimpanan gagal.");

    const complete = await fetch("/api/admin/uploads/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        storageKey: presigned.storageKey,
        filename: file.name,
        contentType: file.type,
        durationMs: await videoDuration(file),
      }),
    });
    const payload = await complete.json().catch(() => ({}));
    if (!complete.ok) throw new Error(payload.error ?? "Gagal mencatat aset.");
    return payload.data as { handle: string };
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const isVideo = file.type.startsWith("video/");
        const isImage = file.type.startsWith("image/") && !isVideo;
        const limit = (isVideo ? MAX_VIDEO_MB : isImage ? MAX_IMAGE_MB : MAX_FILE_MB) * 1024 * 1024;
        if (file.size > limit) {
          throw new Error(
            `${file.name}: melebihi ${isVideo ? MAX_VIDEO_MB : isImage ? MAX_IMAGE_MB : MAX_FILE_MB} MB.`,
          );
        }
        setStatus({ tone: "busy", message: `Mengunggah ${file.name}…` });
        const asset = isVideo
          ? await uploadVideo(file)
          : isImage
            ? await uploadImage(file)
            : await uploadFile(file);
        setStatus({ tone: "ok", message: `Selesai: ${asset.handle}` });
      }
      router.refresh();
    } catch (error) {
      setStatus({ tone: "error", message: error instanceof Error ? error.message : "Gagal." });
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-surface p-5">
      <Label htmlFor="media-file" className="text-sm font-semibold">
        Unggah media
      </Label>
      <p className="mt-1 text-xs text-ink-muted">
        Gambar (JPEG/PNG/WebP, maks 10 MB) diubah ke WebP 1600px. Video MP4/WebM
        (maks 200 MB) diunggah langsung ke Supabase Storage. Dokumen (PDF, DOCX,
        XLSX, PPTX, CSV, ZIP, maks 25 MB) disimpan sebagai lampiran unduhan.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input
          id="media-file"
          ref={fileInput}
          type="file"
          multiple
          accept={`image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm,${FILE_ACCEPT}`}
          disabled={busy}
          onChange={(event) => void handleFiles(event.target.files)}
          className="max-w-sm"
        />
        {busy && <span className="text-sm text-ink-muted">Memproses…</span>}
      </div>
      {status.message && (
        <p
          role="status"
          className={`mt-2 text-sm ${
            status.tone === "error" ? "font-medium text-brand" : "text-ink-soft"
          }`}
        >
          {status.message}
        </p>
      )}
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => fileInput.current?.click()} disabled={busy}>
        Pilih berkas
      </Button>
    </div>
  );
}
