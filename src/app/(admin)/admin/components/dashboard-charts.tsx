"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  XAxis,
  YAxis,
} from "recharts";
import { PieChart as PieIcon } from "lucide-react";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

export type MonthPoint = {
  month: string;
  published: number;
  review: number;
  draft: number;
  views: number;
};

export type StatusSlice = {
  key: string;
  label: string;
  value: number;
  color: string;
};

export type CategoryPoint = {
  name: string;
  total: number;
  published: number;
};

export type AuthorPoint = {
  name: string;
  published: number;
  draft: number;
};

export type TopicPoint = {
  topic: string;
  total: number;
};

export type MediaSlice = {
  name: string;
  value: number;
  bytes: number;
  color: string;
};

const AXIS = {
  axisLine: false,
  tickLine: false,
  tickMargin: 8,
  fontSize: 11,
} as const;

/* -------------------------------------------------------------------------- */
/* Publication flow — the flagship stacked area chart.                         */
/* -------------------------------------------------------------------------- */

const publicationConfig = {
  published: { label: "Terbit", color: "var(--chart-1)" },
  review: { label: "Ditinjau", color: "var(--chart-4)" },
  draft: { label: "Draf", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function PublicationAreaChart({ data }: { data: MonthPoint[] }) {
  return (
    <ChartContainer config={publicationConfig} className="aspect-auto h-[280px] w-full">
      <AreaChart data={data} margin={{ left: -18, right: 8, top: 8, bottom: 0 }}>
        <defs>
          <linearGradient id="fill-published" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-published)" stopOpacity={0.55} />
            <stop offset="95%" stopColor="var(--color-published)" stopOpacity={0.04} />
          </linearGradient>
          <linearGradient id="fill-review" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-review)" stopOpacity={0.45} />
            <stop offset="95%" stopColor="var(--color-review)" stopOpacity={0.04} />
          </linearGradient>
          <linearGradient id="fill-draft" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-draft)" stopOpacity={0.4} />
            <stop offset="95%" stopColor="var(--color-draft)" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="month" {...AXIS} tickLine={false} axisLine={false} />
        <YAxis {...AXIS} allowDecimals={false} width={40} />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent indicator="dot" />}
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Area
          dataKey="published"
          type="natural"
          fill="url(#fill-published)"
          stroke="var(--color-published)"
          strokeWidth={2}
          stackId="flow"
        />
        <Area
          dataKey="review"
          type="natural"
          fill="url(#fill-review)"
          stroke="var(--color-review)"
          strokeWidth={2}
          stackId="flow"
        />
        <Area
          dataKey="draft"
          type="natural"
          fill="url(#fill-draft)"
          stroke="var(--color-draft)"
          strokeWidth={2}
          stackId="flow"
        />
      </AreaChart>
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------- */
/* Reads per month — a single-series area chart.                              */
/* -------------------------------------------------------------------------- */

const viewsConfig = {
  views: { label: "Dibaca", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function ViewsAreaChart({ data }: { data: MonthPoint[] }) {
  return (
    <ChartContainer config={viewsConfig} className="aspect-auto h-[240px] w-full">
      <AreaChart data={data} margin={{ left: -18, right: 8, top: 8, bottom: 0 }}>
        <defs>
          <linearGradient id="fill-views" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-views)" stopOpacity={0.5} />
            <stop offset="95%" stopColor="var(--color-views)" stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="month" {...AXIS} />
        <YAxis {...AXIS} allowDecimals={false} width={40} />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent indicator="line" />}
        />
        <Area
          dataKey="views"
          type="natural"
          fill="url(#fill-views)"
          stroke="var(--color-views)"
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------- */
/* Status mix — donut with a legend list beside it.                           */
/* -------------------------------------------------------------------------- */

export function StatusDonut({
  data,
  total,
  caption,
}: {
  data: StatusSlice[];
  total: number;
  caption?: string;
}) {
  const config: ChartConfig = Object.fromEntries(
    data.map((slice) => [slice.key, { label: slice.label, color: slice.color }]),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <ChartContainer config={config} className="mx-auto aspect-square h-[188px]">
          <PieChart>
            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <Pie
              data={data}
              dataKey="value"
              nameKey="key"
              innerRadius={58}
              outerRadius={86}
              paddingAngle={2}
              strokeWidth={3}
            >
              {data.map((slice) => (
                <Cell key={slice.key} fill={slice.color} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tracking-tight tabular-nums text-ink">
            {total.toLocaleString("id-ID")}
          </span>
          {caption && <span className="text-[11px] font-medium text-ink-muted">{caption}</span>}
        </div>
      </div>

      <ul className="space-y-2">
        {data.map((slice) => {
          const pct = total === 0 ? 0 : Math.round((slice.value / total) * 100);
          return (
            <li key={slice.key} className="flex items-center gap-2 text-sm">
              <span className="size-2.5 rounded-[3px]" style={{ background: slice.color }} />
              <span className="flex-1 text-ink-soft">{slice.label}</span>
              <span className="font-semibold tabular-nums text-ink">{slice.value}</span>
              <span className="w-9 text-right text-xs tabular-nums text-ink-muted">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Category volume — horizontal bars.                                         */
/* -------------------------------------------------------------------------- */

const categoryConfig = {
  published: { label: "Terbit", color: "var(--chart-1)" },
  rest: { label: "Belum terbit", color: "var(--chart-4)" },
} satisfies ChartConfig;

export function CategoryBarChart({ data }: { data: CategoryPoint[] }) {
  const rows = data.map((item) => ({ ...item, rest: Math.max(0, item.total - item.published) }));

  return (
    <ChartContainer config={categoryConfig} className="aspect-auto h-[240px] w-full">
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 12, top: 4, bottom: 4 }} barSize={14}>
        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={92}
          tickLine={false}
          axisLine={false}
          tickMargin={6}
          fontSize={11}
          className="fill-ink-soft"
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
        <Bar dataKey="published" stackId="a" fill="var(--color-published)" radius={[5, 0, 0, 5]} />
        <Bar dataKey="rest" stackId="a" fill="var(--color-rest)" radius={[0, 5, 5, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------- */
/* Contributor output — stacked vertical bars.                               */
/* -------------------------------------------------------------------------- */

const contributorConfig = {
  published: { label: "Terbit", color: "var(--chart-1)" },
  draft: { label: "Draf / ditinjau", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function ContributorBarChart({ data }: { data: AuthorPoint[] }) {
  return (
    <ChartContainer config={contributorConfig} className="aspect-auto h-[240px] w-full">
      <BarChart data={data} margin={{ left: -18, right: 8, top: 8, bottom: 0 }} barSize={22}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="name" {...AXIS} interval={0} height={40} />
        <YAxis {...AXIS} allowDecimals={false} width={40} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="published" stackId="a" fill="var(--color-published)" radius={[0, 0, 0, 0]} />
        <Bar dataKey="draft" stackId="a" fill="var(--color-draft)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------- */
/* Topic spread — radar.                                                      */
/* -------------------------------------------------------------------------- */

const topicConfig = {
  total: { label: "Artikel", color: "var(--chart-5)" },
} satisfies ChartConfig;

export function TopicRadarChart({ data }: { data: TopicPoint[] }) {
  return (
    <ChartContainer config={topicConfig} className="mx-auto aspect-square h-[240px] w-full">
      <RadarChart data={data} outerRadius="72%">
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
        <PolarGrid strokeDasharray="3 3" />
        <PolarAngleAxis dataKey="topic" tick={{ fontSize: 10 }} className="fill-ink-soft" />
        <Radar
          dataKey="total"
          stroke="var(--color-total)"
          fill="var(--color-total)"
          fillOpacity={0.22}
          strokeWidth={2}
        />
      </RadarChart>
    </ChartContainer>
  );
}

/* -------------------------------------------------------------------------- */
/* Media library — donut with byte totals.                                    */
/* -------------------------------------------------------------------------- */

const mediaConfig = {
  value: { label: "Berkas", color: "var(--chart-3)" },
} satisfies ChartConfig;

function formatBytes(bytes: number) {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function MediaDonut({ data, total }: { data: MediaSlice[]; total: number }) {
  const bytes = data.reduce((sum, slice) => sum + slice.bytes, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <ChartContainer config={mediaConfig} className="mx-auto aspect-square h-[168px]">
          <PieChart>
            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={78}
              paddingAngle={3}
              strokeWidth={3}
            >
              {data.map((slice) => (
                <Cell key={slice.name} fill={slice.color} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold tracking-tight tabular-nums text-ink">{total}</span>
          <span className="text-[10px] font-medium text-ink-muted">berkas</span>
        </div>
      </div>

      <ul className="space-y-2">
        {data.map((slice) => (
          <li key={slice.name} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 rounded-[3px]" style={{ background: slice.color }} />
            <span className="flex-1 text-ink-soft">{slice.name}</span>
            <span className="font-semibold tabular-nums text-ink">{slice.value}</span>
            <span className="w-14 text-right text-xs tabular-nums text-ink-muted">
              {formatBytes(slice.bytes)}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1.5 border-t border-line pt-3 text-xs text-ink-muted">
        <PieIcon className="size-3.5" />
        Total penyimpanan {formatBytes(bytes)}
      </p>
    </div>
  );
}
