import { config } from './config.js';

let mailer = null;

async function getMailer() {
  if (!config.alerts.smtpUrl || !config.alerts.emailTo) return null;
  if (!mailer) {
    const { default: nodemailer } = await import('nodemailer');
    mailer = nodemailer.createTransport(config.alerts.smtpUrl);
  }
  return mailer;
}

async function sendTelegram(text) {
  const { telegramBotToken: token, telegramChatId: chatId } = config.alerts;
  if (!token || !chatId) return;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Telegram HTTP ${res.status}: ${await res.text()}`);
}

async function sendEmail(subject, text) {
  const t = await getMailer();
  if (!t) return;
  await t.sendMail({ from: config.alerts.emailFrom, to: config.alerts.emailTo, subject, text });
}

/** Fire-and-forget alert to all configured channels. Never throws. */
export async function sendAlert(subject, text = subject) {
  console.log(`[alert] ${text}`);
  const results = await Promise.allSettled([sendTelegram(text), sendEmail(subject, text)]);
  for (const r of results) if (r.status === 'rejected') console.error('[alert] delivery failed:', r.reason?.message);
}
