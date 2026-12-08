import { getOptionalUser } from "@/lib/auth/dal";
import { unifiedSearch } from "@/lib/search/hybrid";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const q = (searchParams.get("q") ?? "").trim();
  const requestedPage = Math.trunc(Number(searchParams.get("page") ?? 1) || 1);
  const page = Math.min(1000, Math.max(1, requestedPage));
  const requestedLimit = Math.trunc(Number(searchParams.get("limit") ?? 20) || 20);
  const limit = Math.min(50, Math.max(1, requestedLimit));
  const contentType = searchParams.get("content_type");
  const sort = searchParams.get("sort");
  const sortBy = sort === "newest" ? "newest" : "relevance";
  const supportedFormats = ["PHOTO", "VIDEO", "INFOGRAPHIC", "COLUMN"] as const;
  const isSupportedFormat = (
    format: string,
  ): format is (typeof supportedFormats)[number] =>
    supportedFormats.some((supportedFormat) => supportedFormat === format);
  const requestedFormats = searchParams.getAll("format");
  const formats = requestedFormats.filter(isSupportedFormat);
  const requestedDateRange = searchParams.get("time_range");
  const dateRange = (["24h", "7d", "30d", "365d"] as const).find(
    (range) => range === requestedDateRange,
  );
  const type =
    contentType === "article" || contentType === "research" || contentType === "all"
      ? contentType
      : "all";

  if (q.length < 2) {
    return Response.json(
      { success: false, error: { code: "INVALID_QUERY", message: "Query minimal 2 karakter." } },
      { status: 400 },
    );
  }
  if (q.length > 200) {
    return Response.json(
      { success: false, error: { code: "INVALID_QUERY", message: "Query maksimal 200 karakter." } },
      { status: 400 },
    );
  }
  if (requestedFormats.some((format) => !isSupportedFormat(format))) {
    return Response.json(
      { success: false, error: { code: "INVALID_FORMAT", message: "Format pencarian tidak valid." } },
      { status: 400 },
    );
  }
  if (requestedDateRange && !dateRange) {
    return Response.json(
      { success: false, error: { code: "INVALID_TIME_RANGE", message: "Periode pencarian tidak valid." } },
      { status: 400 },
    );
  }
  for (const key of ["date_from", "date_to"]) {
    const value = searchParams.get(key);
    if (value && Number.isNaN(Date.parse(value))) {
      return Response.json(
        { success: false, error: { code: "INVALID_DATE", message: `Parameter ${key} tidak valid.` } },
        { status: 400 },
      );
    }
  }

  const user = await getOptionalUser();
  const result = await unifiedSearch(q, {
    category: searchParams.get("category") ?? undefined,
    contentType: type,
    formats,
    sortBy,
    dateRange,
    dateFrom: searchParams.get("date_from") ?? undefined,
    dateTo: searchParams.get("date_to") ?? undefined,
    author: searchParams.get("author") ?? undefined,
    page,
    limit,
    userId: user?.id ?? null,
  });

  return Response.json({
    success: true,
    data: {
      query: q,
      results: result.items,
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    },
  });
}
