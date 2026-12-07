import { connection } from "next/server";

export const instant = false;

import { requireRole } from "@/lib/auth/dal";
import { AdminHeader } from "../../components/admin-shell";
import { TopicForm } from "../topic-form";
import { loadImageOptions } from "../image-options";

export default async function NewTopicPage() {
  await connection();
  await requireRole("ADMIN");
  const images = await loadImageOptions();

  return (
    <div className="max-w-2xl">
      <AdminHeader title="Topik baru" />
      <div className="rounded-xl border border-line bg-surface p-6">
        <TopicForm
          values={{
            name: "",
            slug: "",
            tagline: "",
            description: "",
            heroImageId: null,
            accentColor: "#0f172a",
            isFeatured: false,
            order: 0,
          }}
          images={images}
        />
      </div>
    </div>
  );
}
