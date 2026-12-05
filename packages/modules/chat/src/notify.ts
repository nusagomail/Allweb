/**
 * Email "ada chat baru" ke pemilik situs (ADR 0033). Memakai konfigurasi email form kontak
 * (ADR 0009: binding `send_email` + alamat penerima `settings.contact.notifyEmail`); bila belum
 * dikonfigurasi, tidak ada email (chat tetap masuk ke inbox admin). Isi pesan tidak dirender
 * sebagai HTML.
 */
export interface ChatNotificationEmail {
  from: { name: string; email: string };
  to: string;
  replyTo?: { name: string; email: string };
  subject: string;
  text: string;
  html: string;
}

export interface ChatNotificationInput {
  siteName: string;
  from: string;
  to: string;
  visitorName?: string | null;
  visitorEmail?: string | null;
  locale: string;
  pageUrl: string;
  message: string;
}

const oneLine = (s: string, max: number): string =>
  s
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .trim()
    .slice(0, max);

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function buildChatNotificationEmail(input: ChatNotificationInput): ChatNotificationEmail {
  const site = oneLine(input.siteName, 120);
  const name = oneLine(input.visitorName ?? '', 80) || 'Pengunjung';
  const rows: [string, string][] = [
    ['Nama', name],
    ...(input.visitorEmail ? ([['Email', input.visitorEmail]] as [string, string][]) : []),
    ['Bahasa', input.locale],
    ['Halaman', input.pageUrl],
  ];
  const footer = 'Balas lewat Admin → Live chat supaya pengunjung melihatnya langsung di situs.';
  const text = [
    `Chat baru di ${site}.`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    input.message,
    '',
    '--',
    footer,
  ].join('\n');
  const html = [
    `<p>Chat baru di <strong>${escapeHtml(site)}</strong>.</p>`,
    '<table>',
    ...rows.map(
      ([k, v]) => `<tr><th align="left">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`,
    ),
    '</table>',
    `<p style="white-space:pre-wrap">${escapeHtml(input.message)}</p>`,
    `<p>${escapeHtml(footer)}</p>`,
  ].join('');
  return {
    from: { name: site, email: input.from },
    to: input.to,
    ...(input.visitorEmail ? { replyTo: { name, email: input.visitorEmail } } : {}),
    subject: oneLine(`[${site}] Chat baru dari ${name}`, 200),
    text,
    html,
  };
}
