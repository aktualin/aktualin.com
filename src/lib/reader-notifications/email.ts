import { publicSiteUrl } from "@/lib/newsletter/token";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface DigestArticle {
  title: string;
  summary: string;
  url: string;
  categoryName: string;
  publishedAt: Date | null;
  coverUrl: string | null;
}

export interface DigestEmailInput {
  articles: DigestArticle[];
  unsubscribeUrl: string;
  manageUrl: string;
}

function fmtDate(value: Date | null): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: "Asia/Jakarta",
  }).format(value);
}

export function renderArticleDigestEmail({
  articles,
  unsubscribeUrl,
  manageUrl,
}: DigestEmailInput): { subject: string; html: string; text: string } {
  const brand = "AKTUALIN";
  const site = publicSiteUrl();
  const dateLabel = fmtDate(new Date());
  const subject =
    articles.length === 1
      ? `Artikel baru: ${articles[0].title}`
      : `${articles.length} artikel baru di Aktualin`;

  const itemsHtml = articles
    .map((a) => {
      const cover = a.coverUrl
        ? `<tr><td style="padding:0 0 12px 0;"><a href="${escapeHtml(a.url)}" style="text-decoration:none;"><img src="${escapeHtml(a.coverUrl)}" alt="" width="584" style="display:block;width:100%;max-width:584px;height:auto;border-radius:6px;" /></a></td></tr>`
        : "";
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;border-bottom:1px solid #eaeae7;padding-bottom:24px;">
        ${cover}
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#b91c1c;padding:0 0 6px 0;">${escapeHtml(a.categoryName)}</td></tr>
        <tr><td style="font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;font-weight:700;padding:0 0 8px 0;"><a href="${escapeHtml(a.url)}" style="color:#111;text-decoration:none;">${escapeHtml(a.title)}</a></td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#444;padding:0 0 10px 0;">${escapeHtml(a.summary)}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;"><a href="${escapeHtml(a.url)}" style="color:#b91c1c;text-decoration:underline;">Baca selengkapnya</a></td></tr>
      </table>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f4f2;color:#111;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Ringkasan artikel terbaru dari Aktualin.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border:1px solid #e4e4e0;">
            <tr>
              <td style="padding:20px 28px;border-bottom:3px solid #c8102e;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;letter-spacing:0.04em;">
                <a href="${escapeHtml(site)}" style="color:#111;text-decoration:none;">${brand}<span style="color:#c8102e;">.</span></a>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 28px 8px 28px;">
                <p style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#666;">Ringkasan artikel baru</p>
                <h1 style="margin:0 0 8px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;color:#111;">Yang baru di Aktualin</h1>
                <p style="margin:0 0 24px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#666;">${escapeHtml(dateLabel)}</p>
                ${itemsHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;border-top:1px solid #eaeae7;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.7;color:#666;">
                <p style="margin:0 0 8px 0;">Anda menerima email ini karena memiliki akun pembaca di Aktualin dan mengaktifkan notifikasi artikel baru.</p>
                <p style="margin:0;">
                  <a href="${escapeHtml(manageUrl)}" style="color:#666;">Kelola notifikasi</a>
                  &nbsp;·&nbsp;
                  <a href="${escapeHtml(unsubscribeUrl)}" style="color:#666;">Berhenti berlangganan</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textItems = articles
    .map((a) => `- [${a.categoryName}] ${a.title}\n  ${a.summary}\n  ${a.url}`)
    .join("\n\n");

  const text = `${brand} — Ringkasan artikel baru\n${dateLabel}\n\n${textItems}\n\nKelola notifikasi: ${manageUrl}\nBerhenti berlangganan: ${unsubscribeUrl}\n`;

  return { subject, html, text };
}
