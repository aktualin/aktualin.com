import { prisma } from "@/lib/prisma";
import type {
  NewsletterCampaignStatus,
  NewsletterSubscriberStatus,
} from "@/generated/prisma/enums";

// Reads and small writes for the newsletter. Delivery work lives in send.ts;
// this module keeps the page, the action and the campaign sender on the same
// definition of "active subscriber".

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export interface SubscriberSummary {
  id: string;
  email: string;
  status: NewsletterSubscriberStatus;
  source: string;
  createdAt: Date;
  unsubscribedAt: Date | null;
}

export async function listSubscribers(): Promise<SubscriberSummary[]> {
  const rows = await prisma.newsletterSubscriber.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      status: true,
      source: true,
      createdAt: true,
      unsubscribedAt: true,
    },
  });
  return rows;
}

export async function subscriberCounts() {
  const [total, active, unsubscribed, bounced] = await Promise.all([
    prisma.newsletterSubscriber.count(),
    prisma.newsletterSubscriber.count({ where: { status: "ACTIVE" } }),
    prisma.newsletterSubscriber.count({ where: { status: "UNSUBSCRIBED" } }),
    prisma.newsletterSubscriber.count({ where: { status: "BOUNCED" } }),
  ]);
  return { total, active, unsubscribed, bounced };
}

export interface CampaignSummary {
  id: string;
  subject: string;
  status: NewsletterCampaignStatus;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  createdAt: Date;
  sentAt: Date | null;
  sentBy: string | null;
}

export async function listCampaigns(): Promise<CampaignSummary[]> {
  const rows = await prisma.newsletterCampaign.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      subject: true,
      status: true,
      totalRecipients: true,
      sentCount: true,
      failedCount: true,
      createdAt: true,
      sentAt: true,
      sentBy: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
    totalRecipients: row.totalRecipients,
    sentCount: row.sentCount,
    failedCount: row.failedCount,
    createdAt: row.createdAt,
    sentAt: row.sentAt,
    sentBy: row.sentBy?.name ?? null,
  }));
}

export async function findSubscriberByToken(token: string) {
  return prisma.newsletterSubscriber.findUnique({
    where: { unsubscribeToken: token },
    select: { id: true, email: true, status: true },
  });
}

/**
 * Idempotent unsubscribe: the second visit through the same link is a no-op
 * that still reads as success, so a mail scanner prefetching the URL does not
 * break the reader's own click.
 */
export async function unsubscribeByToken(token: string) {
  const subscriber = await findSubscriberByToken(token);
  if (!subscriber) return { outcome: "invalid" as const, email: null };

  if (subscriber.status !== "UNSUBSCRIBED") {
    await prisma.newsletterSubscriber.update({
      where: { id: subscriber.id },
      data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() },
    });
  }

  return { outcome: "unsubscribed" as const, email: subscriber.email };
}
