"use client";

import { useMemo, useState } from "react";
import { Download, History, Mail, PenLine, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { CampaignComposer } from "./campaign-composer";
import type { NewsletterCampaignStatus, NewsletterSubscriberStatus } from "@/generated/prisma/enums";

export interface SubscriberView {
  id: string;
  email: string;
  status: NewsletterSubscriberStatus;
  source: string;
  createdAt: string;
  createdAtLabel: string;
  unsubscribedAt: string | null;
  unsubscribedAtLabel: string | null;
}

export interface CampaignView {
  id: string;
  subject: string;
  status: NewsletterCampaignStatus;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  createdAtLabel: string;
  sentAtLabel: string | null;
  sentBy: string | null;
}

const SUBSCRIBER_LABEL: Record<NewsletterSubscriberStatus, string> = {
  ACTIVE: "Aktif",
  UNSUBSCRIBED: "Berhenti",
  BOUNCED: "Bouncing",
};

const SUBSCRIBER_CLASS: Record<NewsletterSubscriberStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  UNSUBSCRIBED: "bg-surface-muted text-ink-muted",
  BOUNCED: "bg-red-50 text-red-600",
};

const CAMPAIGN_LABEL: Record<NewsletterCampaignStatus, string> = {
  DRAFT: "Draf",
  QUEUED: "Antre",
  SENDING: "Mengirim",
  SENT: "Terkirim",
  FAILED: "Gagal",
};

const CAMPAIGN_CLASS: Record<NewsletterCampaignStatus, string> = {
  DRAFT: "bg-surface-muted text-ink-muted",
  QUEUED: "bg-amber-50 text-amber-700",
  SENDING: "bg-blue-50 text-blue-700",
  SENT: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-red-50 text-red-600",
};

function csvCell(value: string | null | undefined): string {
  const text = value ?? "";
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone ?? "text-ink")}>{value}</p>
    </div>
  );
}

export function NewsletterAdmin({
  subscribers,
  campaigns,
  counts,
  adminEmail,
}: {
  subscribers: SubscriberView[];
  campaigns: CampaignView[];
  counts: { total: number; active: number; unsubscribed: number; bounced: number };
  adminEmail: string;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | NewsletterSubscriberStatus>("ALL");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return subscribers.filter((row) => {
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        row.email.toLowerCase().includes(needle) ||
        row.source.toLowerCase().includes(needle)
      );
    });
  }, [query, statusFilter, subscribers]);

  function exportCsv() {
    const header = ["email", "status", "sumber", "terdaftar", "berhenti_pada"];
    const lines = filtered.map((row) => [
      row.email,
      SUBSCRIBER_LABEL[row.status],
      row.source,
      row.createdAt,
      row.unsubscribedAt ?? "",
    ]);
    const csv = [header, ...lines]
      .map((line) => line.map(csvCell).join(","))
      .join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `newsletter-pelanggan-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Tabs defaultValue="pelanggan" className="gap-5">
      <TabsList className="w-full max-w-md">
        <TabsTrigger value="pelanggan">
          <Users /> Pelanggan
        </TabsTrigger>
        <TabsTrigger value="tulis">
          <PenLine /> Tulis Pesan
        </TabsTrigger>
        <TabsTrigger value="riwayat">
          <History /> Riwayat
        </TabsTrigger>
      </TabsList>

      <TabsContent value="pelanggan" className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Total pelanggan" value={counts.total} />
          <Stat label="Aktif" value={counts.active} tone="text-emerald-700" />
          <Stat label="Berhenti" value={counts.unsubscribed} tone="text-ink-soft" />
          <Stat label="Bouncing" value={counts.bounced} tone="text-red-600" />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-44">
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as "ALL" | NewsletterSubscriberStatus)
              }
            >
              <SelectTrigger aria-label="Filter status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua status</SelectItem>
                <SelectItem value="ACTIVE">Aktif</SelectItem>
                <SelectItem value="UNSUBSCRIBED">Berhenti</SelectItem>
                <SelectItem value="BOUNCED">Bouncing</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="relative min-w-48 flex-1 sm:max-w-64">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari email…"
              aria-label="Cari email"
              className="pl-8"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="ml-auto"
          >
            <Download className="size-4" />
            Export CSV
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Sumber</TableHead>
                <TableHead>Terdaftar</TableHead>
                <TableHead className="hidden lg:table-cell">Berhenti</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-ink-muted">
                    {subscribers.length === 0
                      ? "Belum ada pelanggan. Form di footer akan mengisi daftar ini."
                      : "Tidak ada pelanggan yang cocok dengan filter."}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-ink">{row.email}</TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        SUBSCRIBER_CLASS[row.status],
                      )}
                    >
                      {SUBSCRIBER_LABEL[row.status]}
                    </span>
                  </TableCell>
                  <TableCell className="text-ink-soft">{row.source}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-ink-muted">
                    {row.createdAtLabel}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-xs text-ink-muted lg:table-cell">
                    {row.unsubscribedAtLabel ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="text-xs text-ink-muted">
          Menampilkan {filtered.length} dari {subscribers.length} pelanggan. CSV mengikuti
          filter yang aktif.
        </p>
      </TabsContent>

      <TabsContent value="tulis">
        <CampaignComposer adminEmail={adminEmail} activeCount={counts.active} />
      </TabsContent>

      <TabsContent value="riwayat" className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subjek</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Penerima</TableHead>
                <TableHead className="text-right">Terkirim</TableHead>
                <TableHead className="text-right">Gagal</TableHead>
                <TableHead className="hidden lg:table-cell">Dikirim</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-ink-muted">
                    Belum ada kampanye. Mulai dari tab Tulis Pesan.
                  </TableCell>
                </TableRow>
              )}
              {campaigns.map((campaign) => (
                <TableRow key={campaign.id}>
                  <TableCell className="max-w-72">
                    <span className="block truncate font-medium text-ink">
                      {campaign.subject}
                    </span>
                    {campaign.sentBy && (
                      <span className="text-[11px] text-ink-muted">
                        oleh {campaign.sentBy}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={cn("rounded-full", CAMPAIGN_CLASS[campaign.status])}
                    >
                      {CAMPAIGN_LABEL[campaign.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {campaign.totalRecipients}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-700">
                    {campaign.sentCount}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      campaign.failedCount > 0 ? "text-red-600" : "text-ink-muted",
                    )}
                  >
                    {campaign.failedCount}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-xs text-ink-muted lg:table-cell">
                    {campaign.sentAtLabel ?? campaign.createdAtLabel}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {campaigns.length > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Mail className="size-3.5" />
            Riwayat menampilkan 50 kampanye terakhir.
          </p>
        )}
      </TabsContent>
    </Tabs>
  );
}
