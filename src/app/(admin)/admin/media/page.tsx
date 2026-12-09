import Image from "next/image";
import { FileText } from "lucide-react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DeleteButton } from "@/app/(admin)/admin/components/delete-button";
import { MediaUploader } from "./media-uploader";
import { CopyHandle } from "./copy-handle";
import { deleteMediaAction, updateMediaAction } from "./actions";

export const instant = false;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  await connection();
  const [user, { saved, error }, media] = await Promise.all([
    requireRole("ADMIN", "WRITER", "REVIEWER"),
    searchParams,
    prisma.mediaAsset.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        kind: true,
        url: true,
        handle: true,
        alt: true,
        caption: true,
        credit: true,
        byteSize: true,
        mimeType: true,
        downloadCount: true,
        width: true,
        height: true,
        articleMedia: { select: { articleId: true } },
        coverOf: { select: { id: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Media</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {media.length} aset di penyimpanan. Handle dipakai di dalam Markdown:
          <code className="ml-1 rounded bg-surface px-1 py-0.5 font-mono text-xs">
            ::media{"{handle=&quot;…&quot;}"}
          </code>
        </p>
      </div>

      {saved && (
        <p className="rounded-lg border border-line-strong bg-surface px-4 py-3 text-sm font-medium">
          Perubahan media tersimpan.
        </p>
      )}
      {error === "handle" && (
        <p className="rounded-lg border border-brand/30 bg-brand/5 px-4 py-3 text-sm font-medium text-brand">
          Handle tidak valid atau sudah dipakai aset lain.
        </p>
      )}

      <MediaUploader />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {media.map((asset) => {
          const inUse = asset.coverOf.length + asset.articleMedia.length > 0;
          return (
            <article key={asset.id} className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className="relative aspect-[16/10] bg-masthead">
                {asset.kind === "VIDEO" ? (
                  <video
                    src={asset.url}
                    controls
                    preload="metadata"
                    className="h-full w-full object-contain"
                  />
                ) : asset.kind === "FILE" ? (
                  <span className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                    <FileText className="size-9 text-ink-muted" />
                    <span className="line-clamp-2 text-sm font-semibold">
                      {asset.alt || asset.handle}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {asset.mimeType} · {formatBytes(asset.byteSize)}
                    </span>
                  </span>
                ) : (
                  <Image
                    src={asset.url}
                    alt={asset.alt || asset.handle}
                    fill
                    sizes="(min-width: 1280px) 360px, (min-width: 640px) 45vw, 100vw"
                    className="object-cover"
                  />
                )}
                <span className="absolute left-2 top-2">
                  <Badge variant={asset.kind === "VIDEO" ? "default" : "secondary"}>
                    {asset.kind}
                  </Badge>
                </span>
              </div>

              <form action={updateMediaAction} className="space-y-3 p-4">
                <input type="hidden" name="id" value={asset.id} />

                <div className="space-y-1">
                  <Label htmlFor={`handle-${asset.id}`} className="text-xs">
                    Handle
                  </Label>
                  <Input
                    id={`handle-${asset.id}`}
                    name="handle"
                    defaultValue={asset.handle}
                    className="font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor={`alt-${asset.id}`} className="text-xs">
                    Alt
                  </Label>
                  <Input id={`alt-${asset.id}`} name="alt" defaultValue={asset.alt} />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`caption-${asset.id}`} className="text-xs">
                      Keterangan
                    </Label>
                    <Input
                      id={`caption-${asset.id}`}
                      name="caption"
                      defaultValue={asset.caption ?? ""}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`credit-${asset.id}`} className="text-xs">
                      Kredit
                    </Label>
                    <Input
                      id={`credit-${asset.id}`}
                      name="credit"
                      defaultValue={asset.credit ?? ""}
                    />
                  </div>
                </div>

                <p className="text-xs text-ink-muted">
                  {formatBytes(asset.byteSize)}
                  {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
                  {asset.kind === "FILE" ? ` · ${asset.downloadCount} unduhan` : ""}
                  {inUse
                    ? ` · dipakai ${asset.coverOf.length} sampul, ${asset.articleMedia.length} galeri`
                    : " · belum dipakai"}
                </p>

                {asset.kind === "FILE" && (
                  <p className="rounded bg-surface-muted px-2 py-1.5 font-mono text-[11px] text-ink-soft">
                    {`::download{handle="${asset.handle}"}`}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm">
                    Simpan
                  </Button>
                  <CopyHandle
                    handle={asset.handle}
                    text={
                      asset.kind === "FILE"
                        ? `::download{handle="${asset.handle}"}`
                        : undefined
                    }
                    label={asset.kind === "FILE" ? "Salin directive" : undefined}
                  />
                </div>
              </form>

              <div className="border-t border-line px-4 py-3">
                {user.role === "ADMIN" ? (
                  <DeleteButton
                    action={deleteMediaAction}
                    id={asset.id}
                    title={`Hapus aset "${asset.handle}"?`}
                    description="Artikel yang memakainya akan kehilangan media ini. Berkas di Supabase Storage tetap ada."
                  />
                ) : (
                  <p className="text-xs text-ink-muted">Hanya administrator yang dapat menghapus.</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
