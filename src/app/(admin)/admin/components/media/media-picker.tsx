"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Image as ImageIcon, Link2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface MediaAssetOption {
  id: string;
  kind: "IMAGE" | "VIDEO" | "FILE";
  url?: string;
  handle: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  width: number | null;
  height: number | null;
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  multiple = false,
  kind = "IMAGE",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (assets: MediaAssetOption[]) => void;
  multiple?: boolean;
  kind?: "IMAGE" | "VIDEO" | "FILE";
}) {
  const [assets, setAssets] = useState<MediaAssetOption[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState<"library" | "upload" | "url">("library");
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function loadAssets() {
    const response = await fetch("/api/admin/media");
    const payload = await response.json().catch(() => ({}));
    if (response.ok) {
      setAssets((payload.data as MediaAssetOption[]).filter((item) => {
        if (kind === "IMAGE") return item.kind === "IMAGE";
        if (kind === "FILE") return item.kind === "FILE";
        return true;
      }));
    }
  }

  useEffect(() => {
    if (!open) return;
    setSelected([]);
    setStatus("");
    void loadAssets();
  }, [open, kind]);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setStatus("Mengunggah…");
    try {
      const uploaded: MediaAssetOption[] = [];
      for (const file of Array.from(files)) {
        // Video does not belong in the picker (it needs the presign route), but
        // images and attachments both go through the direct upload endpoint.
        if (file.type.startsWith("video/")) continue;
        {
          const body = new FormData();
          body.set("file", file);
          const response = await fetch("/api/admin/uploads", { method: "POST", body });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error ?? "Unggahan berkas gagal.");
          const handle = payload.data.handle as string;
          await loadAssets();
          const library = await fetch("/api/admin/media").then((item) => item.json());
          const asset = (library.data as MediaAssetOption[]).find((item) => item.handle === handle);
          if (asset) uploaded.push(asset);
        }
      }
      setStatus("Unggahan selesai.");
      await loadAssets();
      if (uploaded.length) onSelect(uploaded);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unggahan gagal.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function addUrl() {
    if (!url.trim()) return;
    setBusy(true);
    setStatus("Menambahkan URL…");
    try {
      const response = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim(), alt }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "URL media gagal ditambahkan.");
      const asset = payload.data as MediaAssetOption;
      await loadAssets();
      onSelect([asset]);
      setUrl("");
      setAlt("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "URL media gagal.");
    } finally {
      setBusy(false);
    }
  }

  function toggle(asset: MediaAssetOption) {
    if (!multiple) {
      onSelect([asset]);
      onClose();
      return;
    }
    setSelected((current) =>
      current.includes(asset.id)
        ? current.filter((id) => id !== asset.id)
        : [...current, asset.id],
    );
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">Pustaka media</h2>
            <p className="text-xs text-ink-muted">Pilih dari Supabase, unggah perangkat, atau masukkan URL.</p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={onClose} aria-label="Tutup"><X className="size-4" /></Button>
        </header>
        <nav className="flex border-b border-line px-5" aria-label="Sumber media">
          {([
            ["library", "Pustaka", ImageIcon],
            ["upload", "Unggah PC", Upload],
            ["url", "URL", Link2],
          ] as const).map(([value, label, Icon]) => (
            <button
              type="button"
              key={value}
              onClick={() => setTab(value)}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${tab === value ? "border-brand text-brand" : "border-transparent text-ink-muted"}`}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === "library" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {assets.map((asset) => {
                const isSelected = selected.includes(asset.id);
                return (
                  <button
                    type="button"
                    key={asset.id}
                    onClick={() => toggle(asset)}
                    className={`group overflow-hidden rounded-lg border text-left ${isSelected ? "border-brand ring-2 ring-brand/20" : "border-line"}`}
                  >
                    <div className="relative aspect-[4/3] bg-surface-muted">
                      {asset.kind === "VIDEO" ? (
                        <video src={asset.url} muted preload="metadata" className="h-full w-full object-cover" />
                      ) : asset.kind === "FILE" ? (
                        <span className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center">
                          <FileText className="size-7 text-ink-muted" />
                          <span className="line-clamp-2 text-[11px] font-semibold text-ink-soft">
                            {asset.alt || asset.handle}
                          </span>
                        </span>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={asset.url} alt={asset.alt || asset.handle} className="h-full w-full object-cover" />
                      )}
                      {isSelected && <span className="absolute right-2 top-2 rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">Dipilih</span>}
                    </div>
                    <p className="truncate px-3 py-2 text-xs font-semibold">{asset.alt || asset.handle}</p>
                  </button>
                );
              })}
              {assets.length === 0 && <p className="col-span-full text-sm text-ink-muted">Belum ada media.</p>}
            </div>
          )}
          {tab === "upload" && (
            <div className="rounded-xl border border-dashed border-line-strong p-8 text-center">
              <Upload className="mx-auto size-8 text-ink-muted" />
              <p className="mt-3 text-sm font-semibold">Unggah satu atau banyak berkas</p>
              <p className="mt-1 text-xs text-ink-muted">Gambar diproses ke WebP. Video mendukung MP4/WebM. Dokumen (PDF/DOCX/XLSX/PPTX/CSV/ZIP) maks 25 MB.</p>
              <Input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/csv,application/zip" className="mx-auto mt-4 max-w-sm" onChange={(event) => void uploadFiles(event.target.files)} disabled={busy} />
              {status && <p className="mt-3 text-sm text-ink-muted">{status}</p>}
            </div>
          )}
          {tab === "url" && (
            <div className="mx-auto max-w-xl space-y-4">
              <div className="space-y-2">
                <Label htmlFor="media-url">URL gambar</Label>
                <Input id="media-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/gambar.jpg" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="media-alt">Teks alternatif</Label>
                <Input id="media-alt" value={alt} onChange={(event) => setAlt(event.target.value)} placeholder="Deskripsi singkat gambar" />
              </div>
              <Button type="button" onClick={() => void addUrl()} disabled={busy || !url.trim()}>{busy ? "Menambahkan…" : "Gunakan URL"}</Button>
              {status && <p className="text-sm text-ink-muted">{status}</p>}
            </div>
          )}
        </div>
        {multiple && (
          <footer className="flex items-center justify-between border-t border-line px-5 py-3">
            <p className="text-xs text-ink-muted">{selected.length} media dipilih</p>
            <Button
              type="button"
              disabled={selected.length === 0}
              onClick={() => {
                onSelect(assets.filter((asset) => selected.includes(asset.id)));
                onClose();
              }}
            >
              Gunakan pilihan
            </Button>
          </footer>
        )}
      </div>
    </div>
  );
}

export function MediaPickerField({
  name,
  label,
  initialValue,
  initialLabel,
  options,
  kind = "IMAGE",
}: {
  name: string;
  label: string;
  initialValue?: string;
  initialLabel?: string;
  options: MediaAssetOption[];
  kind?: "IMAGE" | "VIDEO" | "FILE";
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(initialValue ?? "");
  const [display, setDisplay] = useState(initialLabel ?? "");

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={value} />
      <Label>{label}</Label>
      <Button type="button" variant="outline" className="h-auto w-full justify-start gap-3 p-2" onClick={() => setOpen(true)}>
        {value ? (
          (() => {
            const asset = options.find((item) => item.id === value);
            return asset ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.url} alt="" className="h-12 w-16 rounded object-cover" />
                <span className="min-w-0 truncate text-sm">{asset.alt || asset.handle}</span>
              </>
            ) : <span className="text-sm">{display || value}</span>;
          })()
        ) : (
          <>
            <ImageIcon className="size-5 text-ink-muted" />
            <span className="text-sm text-ink-muted">Pilih media</span>
          </>
        )}
      </Button>
      {value && (
        <Button type="button" variant="ghost" size="sm" onClick={() => { setValue(""); setDisplay(""); }}>
          Hapus pilihan
        </Button>
      )}
      <MediaPickerModal
        open={open}
        onClose={() => setOpen(false)}
        kind={kind}
        onSelect={(assets) => {
          const asset = assets[0];
          if (asset) {
            setValue(asset.id);
            setDisplay(asset.alt || asset.handle);
          }
        }}
      />
    </div>
  );
}
