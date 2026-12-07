import { getNavigation } from "@/lib/content";

export async function GET() {
  const categories = await getNavigation();
  return Response.json({ data: categories });
}
