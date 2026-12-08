import { connection } from "next/server";

// Sibling navigations between admin pages are still validated, so each page
// opts out individually; the layout flag only covers entering the panel.
export const instant = false;
import { requireRole } from "@/lib/auth/dal";
import { getStrings } from "@/lib/settings";
import { loadEditorOptions } from "@/lib/admin/editor-options";
import { ArticleEditor } from "@/app/(admin)/admin/components/article-editor";

export default async function NewArticlePage() {
  await connection();
  const [user, options, strings] = await Promise.all([
    requireRole("ADMIN", "WRITER"),
    loadEditorOptions(),
    getStrings(),
  ]);

  return (
    <ArticleEditor
      videoTitle={strings["article.videoTitle"]}
      options={options}
      initial={{
        title: "",
        slug: "",
        kicker: "",
        summary: "",
        content: "",
        categoryId: options.categories[0]?.id ?? "",
        authorId: user.id,
        status: "DRAFT",
        format: "STANDARD",
        readMinutes: 3,
        publishedAt: "",
        scheduledAt: "",
        coverId: "",
        topicIds: [],
        isBreaking: false,
        isFeatured: false,
        isLive: false,
        seoTitle: "",
        seoDescription: "",
        seoKeywords: "",
        canonicalUrl: "",
        socialImageId: "",
        noIndex: false,
      }}
    />
  );
}
