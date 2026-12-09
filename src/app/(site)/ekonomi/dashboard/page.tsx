import type { Metadata } from "next";
import { connection } from "next/server";
import { getEconomyDashboardData } from "@/lib/economy/queries";
import type {
  EconomyChanges,
  ExchangeRateChange,
  IndicatorSnapshot,
} from "@/lib/economy/types";
import { EconomyRateChart } from "./economy-dashboard";

export const metadata: Metadata = {
  title: "Dashboard Ekonomi — Kurs USD/IDR & Indikator Indonesia",
  description:
    "Pantau kurs pasar USD/IDR, perubahan harian hingga tahunan, dan indikator ekonomi Indonesia dengan sumber data yang tercatat.",
};

const rupiahFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const decimalFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const percentFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

function formatRupiah(value: number): string {
  return `Rp ${rupiahFormatter.format(value)}`;
}

function formatSignedRupiah(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}Rp ${rupiahFormatter.format(Math.abs(value))}`;
}

function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${percentFormatter.format(value)}%`;
}

function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatIndicatorValue(indicator: IndicatorSnapshot): string {
  const value = decimalFormatter.format(indicator.value);
  if (!indicator.unit) return value;
  if (indicator.unit === "%") return `${value}%`;
  return `${value} ${indicator.unit}`;
}

function moveWord(percent: number): string {
  if (percent > 0.05) return "naik";
  if (percent < -0.05) return "turun";
  return "relatif stabil";
}

function ChangeCard({ label, change }: { label: string; change: ExchangeRateChange | null }) {
  if (!change) {
    return (
      <div className="rounded-lg border border-line bg-surface p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">{label}</p>
        <p className="mt-2 text-sm text-ink-muted">Belum cukup data</p>
      </div>
    );
  }

  const isUp = change.absolute > 0;
  const isFlat = change.absolute === 0;

  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">{label}</p>
      <p
        className={
          isFlat
            ? "mt-2 text-lg font-bold tabular-nums text-ink"
            : isUp
              ? "mt-2 text-lg font-bold tabular-nums text-brand"
              : "mt-2 text-lg font-bold tabular-nums text-chart-3"
        }
      >
        {formatPercent(change.percent)}
      </p>
      <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
        {formatSignedRupiah(change.absolute)}
      </p>
      <p className="mt-2 text-[11px] leading-4 text-ink-muted">
        Dibanding {formatDate(change.fromDate)} · {formatRupiah(change.fromRate)}
      </p>
    </div>
  );
}

function IndicatorCard({ indicator }: { indicator: IndicatorSnapshot }) {
  return (
    <article className="flex flex-col justify-between rounded-lg border border-line bg-surface p-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
          {indicator.label}
        </p>
        <p className="mt-2 text-2xl font-bold tabular-nums text-ink">
          {formatIndicatorValue(indicator)}
        </p>
      </div>
      <div className="mt-3 text-[11px] leading-4 text-ink-muted">
        <p>
          {formatDate(indicator.asOf)}
          {indicator.period ? ` · ${indicator.period}` : ""}
        </p>
        {indicator.sourceUrl ? (
          <a
            href={indicator.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="story-link font-semibold text-ink-soft hover:text-brand"
          >
            {indicator.sourceName}
          </a>
        ) : (
          <p>{indicator.sourceName}</p>
        )}
      </div>
    </article>
  );
}

function EmptyPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong bg-surface-muted px-6 py-8 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-ink-muted">{children}</p>
    </div>
  );
}

function buildAnalysis({
  rate,
  series,
  changes,
}: {
  rate: { date: string; value: number };
  series: { firstDate: string; lastDate: string; low: number | null; high: number | null; percent: number | null };
  changes: EconomyChanges;
}) {
  const monthly = changes.monthly;
  const yearly = changes.yearly;
  const direction = monthly ? moveWord(monthly.percent) : "bergerak";
  const monthlySentence = monthly
    ? `Dalam sekitar 30 hari, kurs ${direction} ${formatPercent(monthly.percent)} dari ${formatRupiah(monthly.fromRate)} pada ${formatDate(monthly.fromDate)} menjadi ${formatRupiah(monthly.toRate)}.`
    : "Perbandingan 30 hari belum dapat dihitung karena histori data masih terbatas.";

  const rangeSentence =
    series.low != null && series.high != null
      ? `Selama periode yang ditampilkan, kurs bergerak di kisaran ${formatRupiah(series.low)} hingga ${formatRupiah(series.high)}.`
      : "";

  const yearlySentence = yearly
    ? `Dibanding setahun lalu (${formatDate(yearly.fromDate)}), kurs ${moveWord(yearly.percent)} ${formatPercent(yearly.percent)}.`
    : "Perbandingan tahunan belum tersedia.";

  return [
    {
      question: "Apa yang terjadi?",
      answer: `Kurs pasar USD/IDR berada di ${formatRupiah(rate.value)} per 1 USD pada ${formatDate(rate.date)}. ${monthlySentence} ${rangeSentence} ${yearlySentence}`.trim(),
    },
    {
      question: "Mengapa hal ini terjadi?",
      answer:
        "Penyebab pasti pergerakan kurs tidak dapat disimpulkan hanya dari data harga. Yang dapat dikatakan adalah kurs bergerak mengikuti interaksi permintaan dan penawaran valuta asing. Angka pada dashboard ini adalah catatan historis, bukan penjelasan kausal atas kebijakan atau peristiwa tertentu.",
    },
    {
      question: "Faktor apa yang perlu dicermati?",
      answer:
        "Beberapa faktor yang lazim memengaruhi rupiah: arah suku bunga The Fed dan Bank Indonesia, arus modal asing ke pasar keuangan domestik, harga komoditas ekspor, kondisi neraca perdagangan dan cadangan devisa, serta sentimen risiko global. Perubahan salah satu faktor dapat menggeser kurs tanpa pola yang seragam.",
    },
    {
      question: "Bagaimana dampaknya ke Indonesia?",
      answer:
        "Rupiah yang melemah membuat barang impor relatif lebih mahal sehingga dapat menambah tekanan inflasi. Pemerintah dan dunia usaha juga menghadapi biaya valuta asing yang lebih tinggi, sementara eksportir berpotensi lebih kompetitif. Ruang kebijakan Bank Indonesia ikut dipengaruhi oleh stabilitas kurs dan inflasi.",
    },
    {
      question: "Siapa yang terdampak?",
      answer:
        "Dampak paling langsung dirasakan importir, pelaku usaha yang memakai bahan baku impor, investor asing, dan pemerintah melalui biaya pembayaran utang luar negeri. Eksportir dan sektor pariwisata dapat merasakan efek yang berbeda. Masyarakat umum terdampak secara tidak langsung melalui harga barang dan jasa.",
    },
    {
      question: "Apa dampaknya bagi masyarakat?",
      answer:
        "Pelemahan rupiah dapat membuat harga barang impor, komponen elektronik, obat-obatan, dan biaya perjalanan atau pendidikan ke luar negeri terasa lebih mahal. Daya beli rumah tangga dapat tertekan bila kenaikan biaya itu diteruskan ke harga jual. Sebaliknya, penguatan rupiah meringankan biaya tersebut.",
    },
    {
      question: "Apa yang perlu diperhatikan?",
      answer:
        "Pantau rilis resmi inflasi, cadangan devisa, neraca perdagangan, serta keputusan suku bunga Bank Indonesia dan The Fed. Perhatikan juga tanggal pembaruan data pada dashboard ini. Dashboard menampilkan data historis dari sumber yang tercatat dan bukan rekomendasi investasi atau prakiraan kurs.",
    },
  ];
}

export default async function EconomyDashboardPage() {
  await connection();
  const data = await getEconomyDashboardData();
  const latest = data.latest;
  const series30 = data.seriesByRange[30];
  const stats30 = data.statsByRange[30];
  const analysis =
    latest && series30.length > 0
      ? buildAnalysis({
          rate: { date: latest.date, value: latest.rate },
          series: {
            firstDate: series30[0].date,
            lastDate: series30[series30.length - 1].date,
            low: stats30.low,
            high: stats30.high,
            percent: stats30.changePercent,
          },
          changes: data.changes,
        })
      : [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">Ekonomi</p>
      <h1 className="headline mt-2 text-3xl sm:text-4xl">Dashboard Ekonomi Indonesia</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-ink-muted sm:text-base">
        Kurs pasar USD/IDR beserta perubahan harian, mingguan, bulanan, dan tahunan. Semua angka
        diambil dari basis data redaksi dan disertai sumbernya. Data indikator resmi ditampilkan
        hanya jika tersedia.
      </p>
      {data.updatedAt && (
        <p className="mt-2 text-xs text-ink-muted">
          Pembaruan data terakhir: <span className="font-semibold text-ink-soft">{formatDate(data.updatedAt)}</span>
        </p>
      )}

      <section className="mt-8 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-5 sm:p-6 lg:col-span-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
            Kurs pasar terbaru
          </p>
          {latest ? (
            <>
              <p className="mt-2 flex flex-wrap items-baseline gap-2">
                <span className="headline text-4xl tabular-nums">{formatRupiah(latest.rate)}</span>
                <span className="text-sm text-ink-muted">/ USD</span>
              </p>
              <p className="mt-2 text-xs leading-5 text-ink-muted">
                Per {formatDate(latest.date)} · {latest.provider} · {latest.rateType}
              </p>
              {data.changes.daily && (
                <p className="mt-4 border-t border-line pt-3 text-sm">
                  <span className="font-semibold text-ink">
                    {data.changes.daily.absolute > 0
                      ? "Rupiah melemah"
                      : data.changes.daily.absolute < 0
                        ? "Rupiah menguat"
                        : "Rupiah stabil"}
                  </span>{" "}
                  <span className="tabular-nums text-ink-muted">
                    {formatPercent(data.changes.daily.percent)} dalam sehari
                  </span>
                </p>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 text-2xl font-bold text-ink-muted">Data belum tersedia</p>
              <p className="mt-2 text-xs leading-5 text-ink-muted">
                Belum ada baris kurs di basis data. Kartu ini akan terisi setelah sinkronisasi
                data berjalan.
              </p>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          <ChangeCard label="Harian" change={data.changes.daily} />
          <ChangeCard label="Mingguan" change={data.changes.weekly} />
          <ChangeCard label="Bulanan" change={data.changes.monthly} />
          <ChangeCard label="Tahunan" change={data.changes.yearly} />
        </div>
      </section>

      <EconomyRateChart seriesByRange={data.seriesByRange} statsByRange={data.statsByRange} />

      <section className="mt-10">
        <h2 className="headline text-2xl">Indikator ekonomi</h2>
        <span className="section-rule mt-2" aria-hidden />
        <p className="mt-3 text-sm text-ink-muted">
          BI Rate, inflasi, cadangan devisa, PDB, IHSG, emas, dan minyak hanya ditampilkan bila
          nilainya sudah tercatat di basis data.
        </p>
        {data.indicators.length === 0 ? (
          <div className="mt-5">
            <EmptyPanel title="Data belum tersedia">
              Indikator ekonomi belum dimasukkan. Dashboard tidak menampilkan angka perkiraan atau
              angka contoh.
            </EmptyPanel>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.indicators.map((indicator) => (
              <IndicatorCard key={`${indicator.key}-${indicator.asOf}`} indicator={indicator} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="headline text-2xl">Analisis singkat</h2>
        <span className="section-rule mt-2" aria-hidden />
        {analysis.length === 0 ? (
          <div className="mt-5">
            <EmptyPanel title="Analisis belum tersedia">
              Analisis membutuhkan data kurs yang sudah tersimpan. Tidak ada narasi angka yang
              dibuat tanpa data.
            </EmptyPanel>
          </div>
        ) : (
          <>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-ink-muted">
              Tujuh pertanyaan berikut dijawab secara generik berdasarkan data kurs yang tampil.
              Angka yang disebut berasal dari basis data; faktor penyebab dijelaskan sebagai
              kemungkinan, bukan kesimpulan sebab-akibat.
            </p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {analysis.map((item, index) => (
                <article key={item.question} className="rounded-lg border border-line bg-surface p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-brand">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="headline mt-1 text-lg">{item.question}</h3>
                  <p className="mt-2 text-sm leading-6 text-ink-muted">{item.answer}</p>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="mt-10 border-t border-line-strong pt-6">
        <h2 className="headline text-xl">Sumber & tanggal data</h2>
        {data.sources.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Belum ada sumber data yang tercatat.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {data.sources.map((source) => (
              <li key={`${source.name}-${source.url ?? ""}`} className="text-ink-muted">
                {source.url ? (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="story-link font-semibold text-ink-soft hover:text-brand"
                  >
                    {source.name}
                  </a>
                ) : (
                  <span className="font-semibold text-ink-soft">{source.name}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 max-w-3xl text-xs leading-5 text-ink-muted">
          {latest
            ? `Kurs terakhir tercatat untuk ${formatDate(latest.date)}. `
            : "Belum ada kurs yang tercatat. "}
          Data pasar dapat berbeda dengan kurs resmi Bank Indonesia (JISDOR). Dashboard ini
          menyajikan informasi, bukan rekomendasi keuangan.
        </p>
      </section>
    </main>
  );
}
