// Small, dependency-free SVG charts for the dashboard. Pure presentation:
// callers pass already-aggregated series, nothing fetches or formats here.

type Point = { label: string; value: number };

export function TrendChart({ data }: { data: Point[] }) {
  const width = 560;
  const height = 180;
  const padX = 8;
  const padTop = 16;
  const padBottom = 28;
  const max = Math.max(1, ...data.map((d) => d.value));
  const stepX = (width - padX * 2) / Math.max(1, data.length - 1);
  const plotH = height - padTop - padBottom;

  const coords = data.map((d, i) => ({
    x: padX + i * stepX,
    y: padTop + plotH - (d.value / max) * plotH,
    ...d,
  }));

  const line = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x},${c.y}`).join(" ");
  const area = `${line} L${coords[coords.length - 1].x},${padTop + plotH} L${coords[0].x},${padTop + plotH} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-44 w-full"
      role="img"
      aria-label="Artikel diterbitkan per bulan"
    >
      <defs>
        <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.16" />
          <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Baseline only — no gridlines, keeps the series legible on its own. */}
      <line
        x1={padX}
        y1={padTop + plotH}
        x2={width - padX}
        y2={padTop + plotH}
        stroke="var(--color-line)"
        strokeWidth="1"
      />

      <path d={area} fill="url(#trend-fill)" />
      <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

      {coords.map((c) => (
        <circle key={c.label} cx={c.x} cy={c.y} r="3" fill="var(--color-surface)" stroke="var(--color-brand)" strokeWidth="2">
          <title>{`${c.label}: ${c.value}`}</title>
        </circle>
      ))}

      {coords.map((c) => (
        <text
          key={`${c.label}-label`}
          x={c.x}
          y={height - 6}
          textAnchor="middle"
          className="fill-ink-muted text-[10px]"
        >
          {c.label}
        </text>
      ))}
    </svg>
  );
}

export function CategoryBars({ data }: { data: Point[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));

  if (data.length === 0) {
    return <p className="text-sm text-ink-muted">Belum ada data kategori.</p>;
  }

  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate text-sm text-ink-soft" title={d.label}>
            {d.label}
          </span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
            <span
              className="block h-full rounded-full bg-ink-soft"
              style={{ width: `${Math.max(4, (d.value / max) * 100)}%` }}
            />
          </span>
          <span className="w-8 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
            {d.value}
          </span>
        </li>
      ))}
    </ul>
  );
}
