import { prisma } from "@/lib/prisma";
import { sendMail, mailFailureMessage } from "@/lib/mail";
import { publicSiteUrl } from "@/lib/newsletter/token";
import { createNotifyToken } from "./token";
import { renderArticleDigestEmail } from "./email";

const BATCH_SIZE = 50;
const CONCURRENCY = 5;
const LOOKBACK_DAYS = 7;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function mapWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let cursor = 0;
  async function runner() {
    while (cursor < items.length) {
      const index = cursor++;
      await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runner()));
}

export interface DigestResult {
  status: "COMPLETED" | "SKIPPED" | "FAILED";
  articleCount: number;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  windowStart: string;
  windowEnd: string;
  error?: string;
}

export async function sendReaderDigest(options: { dryRun?: boolean; now?: Date } = {}): Promise<DigestResult> {
  const now = options.now ?? new Date();
  const windowEnd = now;
  const windowStart = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);

  // Advisory lock to prevent overlapping runs.
  const lock = await prisma.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(918273645) as locked`;
  if (!lock[0]?.locked) {
    return {
      status: "SKIPPED",
      articleCount: 0,
      recipientCount: 0,
      sentCount: 0,
      failedCount: 0,
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      error: "Run lain sedang berjalan (lock).",
    };
  }

  const run = await prisma.readerDigestRun.create({
    data: { status: "RUNNING", windowStart, windowEnd },
  });

  const finish = async (patch: Partial<Parameters<typeof prisma.readerDigestRun.update>[0]["data"]> & { status: string }) => {
    await prisma.readerDigestRun.update({
      where: { id: run.id },
      data: { ...patch, finishedAt: new Date() },
    });
    await prisma.$queryRaw`SELECT pg_advisory_unlock(918273645)`;
  };

  try {
    const articles = await prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        publishedAt: { gt: windowStart, lte: windowEnd },
      },
      orderBy: { publishedAt: "desc" },
      take: 20,
      select: {
        slug: true,
        title: true,
        summary: true,
        publishedAt: true,
        category: { select: { name: true } },
        cover: { select: { url: true } },
      },
    });

    if (articles.length === 0) {
      await finish({ status: "SKIPPED", articleCount: 0, recipientCount: 0, sentCount: 0, failedCount: 0 });
      return {
        status: "SKIPPED",
        articleCount: 0,
        recipientCount: 0,
        sentCount: 0,
        failedCount: 0,
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
      };
    }

    const recipients = await prisma.user.findMany({
      where: { role: "CUSTOMER", isActive: true, notifyNewArticles: true },
      select: { id: true, email: true, notifyToken: true, lastArticleDigestAt: true },
    });

    const site = publicSiteUrl();
    let sentCount = 0;
    let failedCount = 0;

    for (const batch of chunk(recipients, BATCH_SIZE)) {
      await mapWithConcurrency(batch, CONCURRENCY, async (user) => {
        const since = user.lastArticleDigestAt ?? new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const personal = articles.filter((a) => a.publishedAt && a.publishedAt > since);
        if (personal.length === 0) return;

        const token = user.notifyToken ?? createNotifyToken();
        if (!user.notifyToken) {
          await prisma.user.update({ where: { id: user.id }, data: { notifyToken: token } });
        }

        const digest = renderArticleDigestEmail({
          articles: personal.map((a) => ({
            title: a.title,
            summary: a.summary,
            url: `${site}/artikel/${a.slug}`,
            categoryName: a.category.name,
            publishedAt: a.publishedAt,
            coverUrl: a.cover?.url ?? null,
          })),
          unsubscribeUrl: `${site}/notifikasi/berhenti?token=${encodeURIComponent(token)}`,
          manageUrl: `${site}/users`,
        });

        if (options.dryRun) {
          sentCount += 1;
          return;
        }

        try {
          await sendMail({ to: user.email, subject: digest.subject, html: digest.html, text: digest.text });
          sentCount += 1;
          await prisma.user.update({ where: { id: user.id }, data: { lastArticleDigestAt: now } });
        } catch (err) {
          failedCount += 1;
          console.error("[reader-digest] gagal kirim ke", user.email, mailFailureMessage(err));
        }
      });
    }

    const status = failedCount > 0 && sentCount === 0 ? "FAILED" : "COMPLETED";
    await finish({
      status,
      articleCount: articles.length,
      recipientCount: recipients.length,
      sentCount,
      failedCount,
    });

    return {
      status,
      articleCount: articles.length,
      recipientCount: recipients.length,
      sentCount,
      failedCount,
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
    };
  } catch (err) {
    const message = mailFailureMessage(err);
    await finish({ status: "FAILED", error: message.slice(0, 500) }).catch(() => null);
    return {
      status: "FAILED",
      articleCount: 0,
      recipientCount: 0,
      sentCount: 0,
      failedCount: 0,
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      error: message,
    };
  }
}
