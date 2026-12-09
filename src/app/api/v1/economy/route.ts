import { getEconomyData } from "@/lib/economy/queries";
import {
  ECONOMY_RANGES,
  isEconomyRange,
  type EconomyRange,
} from "@/lib/economy/types";

const DEFAULT_RANGE: EconomyRange = 30;

function parseRange(raw: string | null): EconomyRange | "invalid" {
  if (raw === null || raw.trim() === "") return DEFAULT_RANGE;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed)) return "invalid";
  return isEconomyRange(parsed) ? parsed : "invalid";
}

export async function GET(request: Request) {
  const rawRange = new URL(request.url).searchParams.get("range");
  const range = parseRange(rawRange);

  if (range === "invalid") {
    return Response.json(
      {
        success: false,
        error: {
          code: "INVALID_RANGE",
          message: `Parameter range harus salah satu dari: ${ECONOMY_RANGES.join(", ")}.`,
        },
      },
      { status: 400 },
    );
  }

  try {
    const data = await getEconomyData(range);

    return Response.json(
      {
        base: data.base,
        quote: data.quote,
        latest: data.latest,
        changes: data.changes,
        range: data.range,
        series: data.series,
        stats: data.stats,
        indicators: data.indicators,
        sources: data.sources,
        updatedAt: data.updatedAt,
      },
      {
        headers: {
          // Short cache: the underlying history changes at most once a day.
          "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  } catch (error) {
    console.error("[economy/api] Gagal memuat data ekonomi:", error);
    return Response.json(
      {
        success: false,
        error: {
          code: "ECONOMY_UNAVAILABLE",
          message: "Data ekonomi sedang tidak dapat dimuat.",
        },
      },
      { status: 503 },
    );
  }
}
