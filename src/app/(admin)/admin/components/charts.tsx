// A dependency-free sparkline for KPI cards. Pure presentation: the caller
// passes the already-aggregated series. Interactivity lives in the Recharts
// dashboard charts, which are client components.

export function Sparkline({
  data,
  tone = "brand",
  id,
}: {
  data: number[];
  tone?: "brand" | "blue" | "teal" | "amber" | "violet";
  id: string;
}) {
  const width = 120;
  const height = 40;
  const pad = 3;
  const max = Math.max(1, ...data);
  const min = Math.min(...data);
  const span = Math.max(1, max - min);
  const stepX = (width - pad * 2) / Math.max(1, data.length - 1);

  const points = data.map((value, i) => ({
    x: pad + i * stepX,
    y: pad + (height - pad * 2) - ((value - min) / span) * (height - pad * 2),
  }));

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const area = `${line} L${points[points.length - 1].x},${height} L${points[0].x},${height} Z`;

  const stroke = {
    brand: "var(--color-brand)",
    blue: "var(--chart-2)",
    teal: "var(--chart-3)",
    amber: "var(--chart-4)",
    violet: "var(--chart-5)",
  }[tone];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-10 w-full"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
