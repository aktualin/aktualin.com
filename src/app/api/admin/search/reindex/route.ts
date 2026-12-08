import { prisma } from "@/lib/prisma";
import { getApiUser } from "@/lib/auth/dal";

export async function POST(request: Request) {
  const user = await getApiUser("ADMIN", "WRITER", "REVIEWER");
  if (!user) {
    return Response.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => ({}) as Record<string, unknown>);
  const documentType =
    body.documentType === "RESEARCH" ? "RESEARCH" : "ARTICLE";
  const documentId =
    typeof body.documentId === "string" && body.documentId.trim()
      ? body.documentId.trim()
      : null;

  let ids: string[] = [];
  if (documentId) {
    ids = [documentId];
  } else if (documentType === "ARTICLE") {
    const rows = await prisma.article.findMany({ select: { id: true } });
    ids = rows.map((row) => row.id);
  } else {
    const rows = await prisma.research.findMany({ select: { id: true } });
    ids = rows.map((row) => row.id);
  }

  await prisma.searchIndexJob.createMany({
    data: ids.map((id) => ({
      documentType,
      documentId: id,
      contentHash: "",
      status: "PENDING" as const,
      nextAttemptAt: new Date(),
    })),
    skipDuplicates: true,
  });

  for (const id of ids) {
    await prisma.searchIndexJob.update({
      where: {
        documentType_documentId: { documentType, documentId: id },
      },
      data: {
        status: "PENDING",
        lastError: null,
        nextAttemptAt: new Date(),
        contentHash: "",
      },
    });
  }

  return Response.json({
    success: true,
    data: { queued: ids.length, documentType },
  });
}
