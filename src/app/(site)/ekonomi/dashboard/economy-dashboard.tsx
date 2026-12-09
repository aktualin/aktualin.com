"use client";

import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "cn";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import {
  ECONOMY_RANGES,
  ECONOMY_RANGE_LABELS,
  type EconomyRange,
  type EconomyRangeStats,
  type ExchangeRatePoint,
} from "@/lib/economy/types";

const rateConfig = {
  rate: { label: "Kurs USD/IDR", color: "var(--chart-1)" },
} satisfies ChartConfig;

const rupiah = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const compactNumber = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function formatRupiah(value: number): string {
  return `Rp ${rupiah.format(value)}`;
}

function formatCompact(value: number): string {
  return compactNumber.format(value);
}

function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value)}%`;
}

function formatSignedRupiah(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}Rp ${rupiah.format(Math.abs(value))}`;
}

function formatTickDate(iso: string, range: EconomyRange): string {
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

function formatLongDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

type TooltipEntry = {
  value?: unknown;
  payload?: ExchangeRatePoint;
};

function RateTooltip({ active, payload }: { active?: boolean; payload?: unknown }) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;

  const entry = payload[0] as TooltipEntry;
  const point = entry.payload;
  const value = typeof entry.value === "number" ? entry.value : point?.rate;

  if (!point || typeof value !== "number") return null;

  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-ink">{formatLongDate(point.date)}</p>
      <p className="mt-1 text-sm font-bold tabular-nums text-brand">{formatRupiah(value)}</p>
      <p className="mt-0.5 text-ink-muted">per USD · {point.provider}</p>
    </div>
  );
}

function RangeButton({
  range,
  active,
  onSelect,
}: {
  range: EconomyRange;
  active: boolean;
  onSelect: (range: EconomyRange) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(range)}
      aria-pressed={active}
      className={cn(
        "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
        active
          ? "bg-ink text-white"
          : "text-ink-muted hover:bg-surface-muted hover:text-ink",
      )}
    >
      {ECONOMY_RANGE_LABELS[range]}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-t border-line pt-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

export function EconomyRateChart({
  seriesByRange,
  statsByRange,
}: {
  seriesByRange: Record<EconomyRange, ExchangeRatePoint[]>;
  statsByRange: Record<EconomyRange, EconomyRangeStats>;
}) {
  const [range, setRange] = useState<EconomyRange>(30);
  const series = seriesByRange[range] ?? [];
  const stats = statsByRange[range];

  if (series.length === 0) {
    return (
      <section className="mt-6 border border-line bg-surface-muted p-8 text-center">
        <p className="text-sm font-semibold text-ink">Data kurs belum tersedia.</p>
        <p className="mt-2 text-sm text-ink-muted">
          Grafik akan muncul setelah data kurs pasar tersimpan di basis data.
        </p>
      </section>
    );
  }

  const isUp = (stats?.changePercent ?? 0) > 0;

  return (
    <section className="mt-6 rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="headline text-xl">Pergerakan kurs USD/IDR</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {formatLongDate(series[0].date)} – {formatLongDate(series[series.length - 1].date)} ·{" "}
            {series.length} titik data
          </p>
        </div>
        <div
          className="flex flex-wrap gap-1 rounded-lg bg-surface-muted p-1"
          role="group"
          aria-label="Pilih rentang waktu grafik"
        >
          {ECONOMY_RANGES.map((option) => (
            <RangeButton key={option} range={option} active={option === range} onSelect={setRange} />
          ))}
        </div>
      </div>

      <div className="mt-6">
        <ChartContainer config={rateConfig} className="aspect-auto h-[340px] w-full">
          <LineChart data={series} margin={{ left: 4, right: 16, top: 8, bottom: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) => formatTickDate(value, range)}
              tickLine={false}
              axisLine={false}
              minTickGap={32}
              tickMargin={8}
              height={44}
              label={{
                value: "Tanggal",
                position: "insideBottom",
                offset: -2,
                className: "fill-muted-foreground text-[11px]",
              }}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={(value: number) => formatCompact(value)}
              tickLine={false}
              axisLine={false}
              width={64}
              tickMargin={8}
              label={{
                value: "Kurs (Rp/USD)",
                angle: -90,
                position: "insideLeft",
                offset: 8,
                className: "fill-muted-foreground text-[11px]",
              }}
            />
            <Tooltip content={(props) => <RateTooltip active={props.active} payload={props.payload} />} />
            <Line
              type="monotone"
              dataKey="rate"
              stroke="var(--color-rate)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </ChartContainer>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Terendah" value={stats?.low != null ? formatRupiah(stats.low) : "—"} />
        <Stat label="Tertinggi" value={stats?.high != null ? formatRupiah(stats.high) : "—"} />
        <Stat label="Rata-rata" value={stats?.average != null ? formatRupiah(stats.average) : "—"} />
        <Stat
          label="Perubahan periode"
          value={
            stats?.changePercent != null
              ? `${formatSignedRupiah(stats.changeAbsolute ?? 0)} (${formatPercent(stats.changePercent)})`
              : "—"
          }
        />
      </div>
      <p className="mt-4 text-xs text-ink-muted">
        {isUp
          ? "Kurs naik berarti rupiah melemah terhadap dolar AS."
          : "Kurs turun berarti rupiah menguat terhadap dolar AS."}{" "}
        Sumbu Y dalam rupiah per 1 USD.
      </p>
    </section>
  );
}
