/**
 * Konfigurasi live chat dari env Worker (ADR 0033).
 *
 * - `LIVE_CHAT` = "1" menyalakan layanan (staging, preview, lokal lewat `.dev.vars`); production
 *   "0" sampai pemilik menyetujui.
 * - `CHAT_ROOM`: Durable Object `ChatRoom` (satu objek per percakapan). Preview memakai objek
 *   milik Worker staging.
 * - `LIVE_CHAT_RATE_LIMIT`: 10 percakapan baru / sambungan per menit per situs + IP.
 */
import { createTranslator, type Locale, type ResolvedSite } from '@allweb/core';
import { liveChatModuleEnabled, readLiveChatSettings, whatsappLink } from '@allweb/module-chat';
import { env as workerEnv } from 'cloudflare:workers';

interface OptionalLiveChatEnv {
  LIVE_CHAT?: string;
  CHAT_ROOM?: DurableObjectNamespace;
  LIVE_CHAT_RATE_LIMIT?: RateLimit;
}

const liveEnv = (e: unknown = workerEnv): OptionalLiveChatEnv => e as OptionalLiveChatEnv;

/** Namespace Durable Object bila layanan live chat menyala di environment ini. */
export function chatRooms(e?: unknown): DurableObjectNamespace | null {
  const v = liveEnv(e);
  return v.LIVE_CHAT === '1' && v.CHAT_ROOM ? v.CHAT_ROOM : null;
}

/** Live chat tampil di situs ini (layanan menyala & modul `livechat` situs aktif). */
export function liveChatAvailable(site: ResolvedSite, e?: unknown): boolean {
  return liveChatModuleEnabled(site) && chatRooms(e) !== null;
}

/** Data widget: `null` = live chat tidak tampil. `whatsapp` = tautan wa.me siap pakai. */
export function liveChatWidget(
  site: ResolvedSite,
  locale: Locale,
): { whatsapp: string | null } | null {
  if (!liveChatAvailable(site)) return null;
  const { whatsapp } = readLiveChatSettings(site.settings);
  const text = createTranslator(locale)('livechat.whatsappText', { site: site.name });
  return { whatsapp: whatsapp ? whatsappLink(whatsapp, text) : null };
}

/** Rate limit per situs + IP. Tanpa binding: tidak dibatasi. */
export async function liveChatAllowed(key: string, e?: unknown): Promise<boolean> {
  const limiter = liveEnv(e).LIVE_CHAT_RATE_LIMIT;
  if (!limiter) return true;
  return (await limiter.limit({ key })).success;
}
