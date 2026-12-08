import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { deleteResearchAction, saveResearchAction } from "../actions";
import { MediaPickerField } from "../../components/media/media-picker";

export default async function EditResearchPage({
  params,
}: PageProps<"/admin/research/[id]">) {
  await connection();
  await requireRole("ADMIN", "WRITER", "REVIEWER");
  const { id } = await params;
  const [research, categories, authors, media] = await Promise.all([
    prisma.research.findUnique({
      where: { id },
      include: {
        category: { select: { id: true } },
        author: { select: { id: true } },
        cover: { select: { id: true } },
      },
    }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { order: "asc" }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { isActive: true, role: { in: ["ADMIN", "WRITER", "REVIEWER"] } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.mediaAsset.findMany({ where: { kind: "IMAGE" }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, alt: true, url: true } }),
  ]);
  if (!research) notFound();

  return (
    <main className="mx-auto max-w-4xl">
      <h1 className="headline text-2xl">Edit riset</h1>
      <form action={saveResearchAction} className="mt-6 grid gap-5">
        <input type="hidden" name="id" value={research.id} />
        <label className="grid gap-2 text-sm font-bold">
          Judul
          <input name="title" required minLength={3} defaultValue={research.title} className="border border-line px-3 py-2" />
        </label>
        <label className="grid gap-2 text-sm font-bold">
          Slug
          <input name="slug" defaultValue={research.slug} className="border border-line px-3 py-2" />
        </label>
        <label className="grid gap-2 text-sm font-bold">
          Ringkasan
          <textarea name="summary" required minLength={10} rows={3} defaultValue={research.summary} className="border border-line px-3 py-2" />
        </label>
        <label className="grid gap-2 text-sm font-bold">
          Deskripsi
          <textarea name="description" rows={3} defaultValue={research.description} className="border border-line px-3 py-2" />
        </label>
        <label className="grid gap-2 text-sm font-bold">
          Konten Markdown
          <textarea name="content" rows={16} defaultValue={research.content} className="border border-line px-3 py-2 font-mono" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-bold">
            Kategori
            <select name="categoryId" required defaultValue={research.category.id} className="border border-line px-3 py-2">
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold">
            Penulis
            <select name="authorId" required defaultValue={research.author.id} className="border border-line px-3 py-2">
              {authors.map((author) => <option key={author.id} value={author.id}>{author.name}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold">
            Status
            <select name="status" defaultValue={research.status} className="border border-line px-3 py-2">
              <option value="DRAFT">Draf</option>
              <option value="IN_REVIEW">Dalam ulasan</option>
              <option value="PUBLISHED">Terbit</option>
              <option value="ARCHIVED">Diarsipkan</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold">
            Akses
            <select name="access" defaultValue={research.access} className="border border-line px-3 py-2">
              <option value="PUBLIC">Publik</option>
              <option value="SUBSCRIBER">Pelanggan</option>
              <option value="PAID">Berbayar</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold">
            Harga
            <input name="price" type="number" min={0} defaultValue={research.price} className="border border-line px-3 py-2" />
          </label>
          <label className="grid gap-2 text-sm font-bold">
            Sampul
            <MediaPickerField
              name="coverId"
              label=""
              initialValue={research.cover?.id ?? ""}
              initialLabel={media.find((item) => item.id === research.cover?.id)?.alt ?? ""}
              options={media.map((item) => ({
                id: item.id,
                kind: "IMAGE" as const,
                url: item.url,
                handle: item.alt || item.url,
                alt: item.alt,
                caption: null,
                credit: null,
                width: null,
                height: null,
              }))}
            />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input name="isFeatured" type="checkbox" defaultChecked={research.isFeatured} />
          Unggulan
        </label>
        <button type="submit" className="justify-self-start bg-masthead px-5 py-2 text-sm font-bold text-white">
          Simpan riset
        </button>
      </form>
      <form action={deleteResearchAction} className="mt-8 border-t border-line pt-6">
        <input type="hidden" name="id" value={research.id} />
        <button type="submit" className="border border-red-700 px-4 py-2 text-sm font-bold text-red-700">
          Hapus riset
        </button>
      </form>
    </main>
  );
}
