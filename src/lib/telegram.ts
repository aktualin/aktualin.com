import "server-only";

const BOT_TOKEN = () => process.env.TELEGRAM_BOT_TOKEN?.trim();
const CHAT_ID = () => process.env.TELEGRAM_CHAT_ID?.trim();

export function telegramConfigured(): boolean {
  return Boolean(BOT_TOKEN() && CHAT_ID());
}

export async function sendTelegram(text: string): Promise<boolean> {
  const token = BOT_TOKEN();
  const chatId = CHAT_ID();
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000),
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch (err) {
    console.error("[telegram] send failed:", err instanceof Error ? err.message : err);
    return false;
  }
}

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}
