import { prisma } from "@/lib/prisma";
import { sendMail, mailFailureMessage } from "@/lib/mail";
import { publicSiteUrl, unsubscribeUrl } from "@/lib/newsletter/token";
import { STRING_DEFAULTS, type Strings } from "@/lib/strings";

// Campaign delivery. Everything here runs on the server: it owns the SMTP
// transporter, the subscriber list and the delivery log.

const BATCH_SIZE = 50;
const CONCURRENCY = 5;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|table)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface NewsletterEmailInput {
  bodyHtml: string;
  bodyText?: string;
  previewText?: string | null;
  unsubscribe: string;
  note: string;
  footerNote: string;
}

/** The shared frame for every newsletter email: brand, body, unsubscribe link. */
export function renderNewsletterEmail({
  bodyHtml,
  bodyText,
  previewText,
  unsubscribe,
  note,
  footerNote,
}: NewsletterEmailInput): { html: string; text: string } {
  const brand = "AKTUALIN";
  const year = new Date().getFullYear();
  const preview = previewText?.trim();

  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(brand)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f4f2;color:#111;">
    ${preview ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preview)}</div>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border:1px solid #e4e4e0;">
            <tr>
              <td style="padding:20px 28px;border-bottom:3px solid #c8102e;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;letter-spacing:0.04em;">
                ${brand}<span style="color:#c8102e;">.</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.7;color:#222;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px 28px;border-top:1px solid #e4e4e0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#666;">
                <p style="margin:0 0 6px;">${escapeHtml(footerNote)}</p>
                <p style="margin:0 0 6px;">${escapeHtml(note)}</p>
                <p style="margin:0 0 6px;">
                  <a href="${escapeHtml(unsubscribe)}" style="color:#c8102e;text-decoration:underline;">Berhenti berlangganan</a>
                </p>
                <p style="margin:0;">&copy; ${year} Aktualin Media &middot; ${escapeHtml(publicSiteUrl())}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    bodyText?.trim() || htmlToText(bodyHtml),
    "",
    "—",
    footerNote,
    note,
    `Berhenti berlangganan: ${unsubscribe}`,
    `© ${year} Aktualin Media · ${publicSiteUrl()}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { html, text };
}

async function loadFooterCopy() {
  // The sender runs from a Server Action, but reading the two footer strings
  // straight from the table keeps delivery independent of the request cache.
  try {
    const rows = await prisma.contentString.findMany({
      where: { key: { in: ["footer.newsletterNote", "newsletter.footerNote"] } },
      select: { key: true, value: true },
    });
    const copy = new Map(rows.map((row) => [row.key, row.value]));
    return {
      note: copy.get("footer.newsletterNote")?.trim() || STRING_DEFAULTS["footer.newsletterNote"],
      footerNote:
        copy.get("newsletter.footerNote")?.trim() || STRING_DEFAULTS["newsletter.footerNote"],
    };
  } catch {
    return {
      note: STRING_DEFAULTS["footer.newsletterNote"],
      footerNote: STRING_DEFAULTS["newsletter.footerNote"],
    };
  }
}

export async function sendWelcomeEmail(
  to: string,
  unsubscribeToken: string,
  strings: Strings,
) {
  const footer = await loadFooterCopy();
  const body = renderNewsletterEmail({
    bodyHtml: `<p>${escapeHtml(strings["newsletter.welcomeBody"])}</p>`,
    bodyText: strings["newsletter.welcomeBody"],
    unsubscribe: unsubscribeUrl(unsubscribeToken),
    note: footer.note,
    footerNote: footer.footerNote,
  });

  await sendMail({
    to,
    subject: strings["newsletter.welcomeSubject"],
    html: body.html,
    text: body.text,
  });
}

export async function sendTestCampaign(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  previewText?: string | null;
}) {
  const footer = await loadFooterCopy();
  // A test send has no subscriber token, so it points at the unsubscribe page
  // without one: enough to verify the footer renders, impossible to use.
  const body = renderNewsletterEmail({
    bodyHtml: input.html,
    bodyText: input.text,
    previewText: input.previewText,
    unsubscribe: `${publicSiteUrl()}/newsletter/berhenti`,
    note: footer.note,
    footerNote: footer.footerNote,
  });

  return sendMail({
    to: input.to,
    subject: input.subject,
    html: body.html,
    text: body.text,
  });
}

export interface SendCampaignResult {
  total: number;
  sent: number;
  failed: number;
  status: "SENT" | "FAILED";
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }
  return out;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runner() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => runner()),
  );
  return results;
}

/**
 * Send one campaign to every ACTIVE subscriber.
 *
 * Delivery is batched 50 recipients at a time with 5 in flight, and each
 * address is isolated: a mailbox that rejects the message records FAILED and
 * never stops the rest of the batch. The campaign row is updated after every
 * batch so the admin history shows progress even if the process is interrupted.
 */
export async function sendCampaign(campaignId: string): Promise<SendCampaignResult> {
  const campaign = await prisma.newsletterCampaign.findUnique({
    where: { id: campaignId },
    select: {
      id: true,
      subject: true,
      previewText: true,
      contentHtml: true,
      contentText: true,
    },
  });
  if (!campaign) throw new Error("Kampanye tidak ditemukan.");

  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, unsubscribeToken: true },
  });

  await prisma.newsletterCampaign.update({
    where: { id: campaign.id },
    data: {
      status: "SENDING",
      totalRecipients: subscribers.length,
      sentCount: 0,
      failedCount: 0,
      sentAt: null,
    },
  });

  const footer = await loadFooterCopy();
  let sent = 0;
  let failed = 0;

  for (const batch of chunk(subscribers, BATCH_SIZE)) {
    await mapWithConcurrency(batch, CONCURRENCY, async (subscriber) => {
      const body = renderNewsletterEmail({
        bodyHtml: campaign.contentHtml,
        bodyText: campaign.contentText,
        previewText: campaign.previewText,
        unsubscribe: unsubscribeUrl(subscriber.unsubscribeToken),
        note: footer.note,
        footerNote: footer.footerNote,
      });

      let status: "SENT" | "FAILED" = "SENT";
      let error: string | null = null;

      try {
        await sendMail({
          to: subscriber.email,
          subject: campaign.subject,
          html: body.html,
          text: body.text,
        });
        sent += 1;
      } catch (sendError) {
        status = "FAILED";
        error = mailFailureMessage(sendError).slice(0, 500);
        failed += 1;
      }

      await prisma.newsletterDelivery.upsert({
        where: {
          campaignId_subscriberId: {
            campaignId: campaign.id,
            subscriberId: subscriber.id,
          },
        },
        create: {
          campaignId: campaign.id,
          subscriberId: subscriber.id,
          email: subscriber.email,
          status,
          error,
          sentAt: status === "SENT" ? new Date() : null,
        },
        update: {
          email: subscriber.email,
          status,
          error,
          sentAt: status === "SENT" ? new Date() : null,
        },
      });
    });

    await prisma.newsletterCampaign.update({
      where: { id: campaign.id },
      data: { sentCount: sent, failedCount: failed },
    });
  }

  const finalStatus = sent === 0 && failed > 0 ? "FAILED" : "SENT";
  await prisma.newsletterCampaign.update({
    where: { id: campaign.id },
    data: {
      status: finalStatus,
      sentCount: sent,
      failedCount: failed,
      totalRecipients: subscribers.length,
      sentAt: new Date(),
    },
  });

  return { total: subscribers.length, sent, failed, status: finalStatus };
}
