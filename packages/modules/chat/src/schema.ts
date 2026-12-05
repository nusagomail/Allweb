/**
 * Validasi input live chat (ADR 0033). Semua input dari pengunjung & WebSocket lewat sini.
 */
import { LOCALES } from '@allweb/db';
import { z } from 'zod';

export const LIVE_CHAT_LIMITS = {
  /** Panjang maksimum satu pesan. */
  message: 1000,
  name: 80,
  /** Riwayat chatbot yang ikut dibawa saat dialihkan ke admin. */
  transcriptEntries: 6,
  /** Pesan per percakapan; setelah itu pengunjung diminta memulai percakapan baru. */
  messagesPerConversation: 500,
  /** Riwayat yang dikirim saat terhubung. */
  history: 200,
  /** Ukuran maksimum satu frame WebSocket (byte). */
  frameBytes: 4096,
  /** Ukuran body POST mulai percakapan (byte). */
  startBytes: 16 * 1024,
} as const;

/** Teks satu pesan: karakter kontrol dibuang (kecuali baris baru), spasi di ujung dipangkas. */
export const messageText = z
  .string()
  .transform((s) => s.replace(/[^\P{Cc}\n]/gu, '').trim())
  .pipe(z.string().min(1).max(LIVE_CHAT_LIMITS.message));

const oneLine = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim())
    .pipe(z.string().max(max));

const transcriptEntry = z.object({
  role: z.enum(['user', 'bot']),
  text: z
    .string()
    .transform((s) => s.trim().slice(0, LIVE_CHAT_LIMITS.message))
    .pipe(z.string().min(1)),
});

export const startChatSchema = z.object({
  locale: z.enum(LOCALES),
  name: oneLine(LIVE_CHAT_LIMITS.name).optional(),
  email: z
    .string()
    .trim()
    .transform((s) => (s === '' ? undefined : s))
    .pipe(z.email().max(254).optional())
    .optional(),
  message: messageText,
  /** Path halaman (tanpa domain); nilai aneh diganti '/'. */
  page: z
    .string()
    .max(300)
    .optional()
    .transform((p) => (p && p.startsWith('/') && !p.startsWith('//') ? p : '/')),
  /** Riwayat chatbot (maks 6 entri terakhir) bila dialihkan dari chatbot. */
  transcript: z.array(transcriptEntry).max(20).optional(),
});
export type StartChatInput = z.infer<typeof startChatSchema>;

/** `sites.settings.liveChat`. */
export const liveChatSettingsSchema = z.object({
  /** Nomor WhatsApp format internasional tanpa '+' (mis. 6281234567890). */
  whatsapp: z
    .string()
    .regex(/^[1-9]\d{7,14}$/, 'Nomor WhatsApp: angka saja dengan kode negara, mis. 6281234567890')
    .optional(),
});
export type LiveChatSettings = z.infer<typeof liveChatSettingsSchema>;

export function readLiveChatSettings(settings: Record<string, unknown>): LiveChatSettings {
  const parsed = liveChatSettingsSchema.safeParse(settings['liveChat']);
  return parsed.success ? parsed.data : {};
}

/** Nomor dari form admin: spasi, '+', '-' dan tanda kurung dibuang; awalan 0 → 62. */
export function normalizeWhatsapp(input: string): string {
  const digits = input.replace(/[\s+\-().]/g, '');
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

/** Modul live chat menyala untuk situs (`sites.modules.livechat`). */
export const liveChatModuleEnabled = (site: { modules: Record<string, unknown> }): boolean =>
  site.modules['livechat'] === true;
