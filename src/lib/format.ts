const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

export function formatDate(iso: string) {
  return dateFormatter.format(new Date(iso));
}

export function formatDateTime(iso: string) {
  return `${dateFormatter.format(new Date(iso))}, ${timeFormatter.format(new Date(iso))} WIB`;
}

// Relative label ("3 jam lalu"). Depends on the current time, so it is only
// called from cached query functions where the value is captured once.
export function formatRelative(iso: string, now: number = Date.now()) {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));

  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;

  const days = Math.round(hours / 24);
  if (days < 7) return `${days} hari lalu`;

  return formatDate(iso);
}

export function formatViews(views: number) {
  if (views < 1000) return `${views}`;
  if (views < 1_000_000) return `${(views / 1000).toFixed(views < 10_000 ? 1 : 0)} rb`;
  return `${(views / 1_000_000).toFixed(1)} jt`;
}
