import { connection } from "next/server";

export const instant = false;

import { requireRole } from "@/lib/auth/dal";
import { getStrings } from "@/lib/settings";
import { loadEditorOptions } from "@/lib/admin/editor-options";
import { PageEditor } from "../page-editor";

export default async function NewPage() {
  await connection();
  const [, options, strings] = await Promise.all([
    requireRole("ADMIN", "WRITER"),
    loadEditorOptions(),
    getStrings(),
  ]);

  return (
    <PageEditor
      videoTitle={strings["article.videoTitle"]}
      options={{ images: options.images }}
      initial={{
        title: "",
        slug: "",
        summary: "",
        content: "",
        status: "DRAFT",
      }}
    />
  );
}
