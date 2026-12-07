import { revalidateTag } from "next/cache";

// Temporary: proves that a tagged read picks up a write immediately instead of
// waiting out cacheLife. Remove before the admin panel ships (phase 6).
//
//   curl -X POST "http://localhost:3000/api/dev/revalidate?tag=articles"
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const tag = new URL(request.url).searchParams.get("tag");
  if (!tag) {
    return Response.json({ error: "Missing ?tag=" }, { status: 400 });
  }

  revalidateTag(tag, "max");
  return Response.json({ revalidated: tag });
}
