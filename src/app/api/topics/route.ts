import { getAllTopics } from "@/lib/content";

export async function GET() {
  return Response.json({ data: await getAllTopics() });
}
