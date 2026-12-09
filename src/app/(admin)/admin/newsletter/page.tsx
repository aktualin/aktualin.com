import { connection } from "next/server";

// Sibling navigations between admin pages are validated individually, so each
// page opts out of instant navigation on its own.
export const instant = false;

import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import {
  listCampaigns,
  listSubscribers,
  subscriberCounts,
} from "@/lib/newsletter/queries";
import { AdminHeader } from "@/app/(admin)/admin/components/admin-shell";
import {
  NewsletterAdmin,
  type CampaignView,
  type SubscriberView,
} from "./newsletter-admin";

export default async function NewsletterAdminPage() {
  await connection();
  const user = await requireRole("ADMIN");

  const [subscribers, campaigns, counts] = await Promise.all([
    listSubscribers(),
    listCampaigns(),
    subscriberCounts(),
  ]);

  const subscriberViews: SubscriberView[] = subscribers.map((row) => ({
    id: row.id,
    email: row.email,
    status: row.status,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    createdAtLabel: formatDateTime(row.createdAt.toISOString()),
    unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
    unsubscribedAtLabel: row.unsubscribedAt
      ? formatDateTime(row.unsubscribedAt.toISOString())
      : null,
  }));

  const campaignViews: CampaignView[] = campaigns.map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
    totalRecipients: row.totalRecipients,
    sentCount: row.sentCount,
    failedCount: row.failedCount,
    createdAtLabel: formatDateTime(row.createdAt.toISOString()),
    sentAtLabel: row.sentAt ? formatDateTime(row.sentAt.toISOString()) : null,
    sentBy: row.sentBy,
  }));

  return (
    <div>
      <AdminHeader
        title="Newsletter"
        description="Kelola pelanggan, tulis kampanye, dan pantau riwayat pengiriman."
      />
      <NewsletterAdmin
        subscribers={subscriberViews}
        campaigns={campaignViews}
        counts={counts}
        adminEmail={user.email}
      />
    </div>
  );
}
