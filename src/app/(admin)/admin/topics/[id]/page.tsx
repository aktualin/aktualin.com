import { connection } from "next/server";

export const instant = false;

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/dal";
import { AdminHeader } from "../../components/admin-shell";
import { TopicForm } from "../topic-form";
import { loadImageOptions } from "../image-options";

export default async function EditTopicPage({ params }: PageProps<"/admin/topics/[id]">) {
  await connection();
  await requireRole("ADMIN");
  const { id } = await params;

  const [topic, images] = await Promise.all([
    prisma.topic.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        tagline: true,
        description: true,
        heroImageId: true,
        accentColor: true,
        isFeatured: true,
        order: true,
      },
    }),
    loadImageOptions(),
  ]);

  if (!topic) notFound();

  return (
    <div className="max-w-2xl">
      <AdminHeader title="Ubah topik" description={`/topik/${topic.slug}`} />
      <div className="rounded-xl border border-line bg-surface p-6">
        <TopicForm
          values={{
            id: topic.id,
            name: topic.name,
            slug: topic.slug,
            tagline: topic.tagline ?? "",
            description: topic.description ?? "",
            heroImageId: topic.heroImageId,
            accentColor: topic.accentColor,
            isFeatured: topic.isFeatured,
            order: topic.order,
          }}
          images={images}
        />
      </div>
    </div>
  );
}
