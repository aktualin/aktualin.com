"use client";

// Article-embedded economy chart (::chart{indicator="usd-idr" range="90"}).
// Data comes from the public /api/v1/economy route, so an article chart can
// never show numbers the dashboard does not also show. Empty or failed
// responses render an explicit "data belum tersedia" state — never a fake
// flat line.

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ECONOMY_RANGE_LABELS,
  isEconomyRange,
  type EconomyData,
  type EconomyRange,
} from "@/lib/economy/types";

const rupiah = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

function formatAxisDate(iso: string, range: EconomyRange): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return iso;
  const options: Intl.DateTimeFormatOptions =
    range <= 90
      ? { day: "numeric", month: "short", timeZone: "UTC" }
      : range <= 365
        ? { month: "short", year: "2-digit", timeZone: "UTC" }
        : { month: "short", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("id-ID", options).format(date);
}

export function ChartEmbed({
  indicator = "usd-idr",
  range = 90,
  title,
}: {
  indicator?: string;
  range?: number | string;
  title?: string;
}) {
  const parsedRange: EconomyRange = isEconomyRange(Number(range)) ? (Number(range) as EconomyRange) : 90;
  const [data, setData] = useState<EconomyData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/v1/economy?range=${parsedRange}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: EconomyData) => {
        if (alive) setData(json);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [parsedRange]);

  const heading = title || (indicator === "usd-idr" ? "Kurs USD/IDR" : indicator);
  const series = data?.series ?? [];
  const sourceLabel = data?.sources?.map((s) => s.name).filter(Boolean).join(", ");

  return (
    <figure className="my-6 rounded-lg border border-line bg-surface p-4">
      <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-headline text-base font-bold text-ink">{heading}</span>
        <span className="text-xs text-ink-muted">
          {ECONOMY_RANGE_LABELS[parsedRange]} · satuan: Rupiah per 1 USD
        </span>
      </figcaption>

      {failed ? (
        <p className="px-2 py-10 text-center text-sm text-ink-muted" role="status">
          Data grafik belum tersedia.
        </p>
      ) : !data ? (
        <p className="px-2 py-10 text-center text-sm text-ink-muted" role="status">
          Memuat data…
        </p>
      ) : series.length === 0 ? (
        <p className="px-2 py-10 text-center text-sm text-ink-muted" role="status">
          Data grafik belum tersedia untuk periode ini.
        </p>
      ) : (
        <div className="h-64 w-full" role="img" aria-label={`Grafik ${heading} ${ECONOMY_RANGE_LABELS[parsedRange]}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-line" />
              <XAxis
                dataKey="date"
                tickFormatter={(value: string) => formatAxisDate(value, parsedRange)}
                tick={{ fontSize: 11 }}
                axisLine={{ className: "stroke-line" }}
                tickLine={false}
                minTickGap={40}
              />
              <YAxis
                domain={["auto", "auto"]}
                tickFormatter={(value: number) => rupiah.format(value)}
                tick={{ fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={72}
                orientation="right"
              />
              <Tooltip
                formatter={(value) => [
                  `Rp ${rupiah.format(Number(value ?? 0))}`,
                  "USD/IDR",
                ]}
                labelFormatter={(label) => formatAxisDate(String(label ?? ""), parsedRange)}
              />
              <Line
                type="monotone"
                dataKey="rate"
                stroke="var(--chart-1, #2563eb)"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {data && series.length > 0 && (
        <p className="mt-2 text-[11px] text-ink-muted">
          {data.latest
            ? `Terakhir: Rp ${rupiah.format(data.latest.rate)} (${formatAxisDate(data.latest.date, parsedRange)}). `
            : ""}
          {sourceLabel ? `Sumber: ${sourceLabel}.` : ""}
        </p>
      )}
    </figure>
  );
}
