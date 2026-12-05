/**
 * Konfigurasi chatbot situs dari env Worker (ADR 0032).
 *
 * - Production: mati (`AI_GATEWAY_ID` kosong, tanpa binding AI/Vectorize) sampai pemilik setuju.
 * - Staging & preview: Workers AI + Vectorize `allweb-content-staging` lewat gateway `allweb-staging`.
 * - Tes lokal/E2E (`.dev.vars`: `AI_TEST_MODE=1`, `AI_PROVIDER=fake`): penyedia palsu dan pencari
 *   statis (beranda situs), tanpa jaringan & biaya.
 */
import { localizePath, type ResolvedSite } from '@allweb/core';
import {
  aiModuleEnabled,
  resolveAiSetup,
  staticRetriever,
  vectorRetriever,
  workersAiEmbedder,
  type AiSetup,
  type ChatRetriever,
  type EmbeddingBinding,
  type VectorQueryIndex,
} from '@allweb/module-ai';
import { env } from 'cloudflare:workers';

const vars = (): Record<string, unknown> => env as unknown as Record<string, unknown>;
const str = (k: string): string | undefined => {
  const v = vars()[k];
  return typeof v === 'string' ? v : undefined;
};
const testMode = (): boolean => str('AI_TEST_MODE') === '1';
const hasMethod = (v: unknown, name: string): boolean =>
  typeof v === 'object' && v !== null && typeof (v as Record<string, unknown>)[name] === 'function';

export function chatSetup(): AiSetup {
  return resolveAiSetup({
    AI: vars()['AI'],
    AI_GATEWAY_ID: str('AI_GATEWAY_ID'),
    AI_DAILY_LIMIT: str('AI_DAILY_LIMIT'),
    AI_PROVIDER: str('AI_PROVIDER'),
    // Situs lokal berjalan dengan konfigurasi production; mode tes AI diaktifkan terpisah.
    APP_ENV: testMode() ? 'test' : str('APP_ENV'),
  });
}

export function chatRetriever(site: ResolvedSite, setup: AiSetup): ChatRetriever | null {
  if (setup.provider?.name === 'fake') {
    return staticRetriever([
      {
        title: site.name,
        path: localizePath('/', site.defaultLocale, site),
        text: 'Konten uji situs.',
        score: 1,
      },
    ]);
  }
  const ai = vars()['AI'];
  const index = vars()['VECTORIZE'];
  if (!hasMethod(ai, 'run') || !hasMethod(index, 'query') || setup.gatewayId === '') return null;
  return vectorRetriever(
    workersAiEmbedder(ai as EmbeddingBinding, setup.gatewayId),
    index as VectorQueryIndex,
  );
}

/** Widget chatbot tampil di situs ini (layanan aktif & modul AI situs menyala). */
export function chatAvailable(site: ResolvedSite): boolean {
  if (!aiModuleEnabled(site)) return false;
  const setup = chatSetup();
  return setup.provider !== null && chatRetriever(site, setup) !== null;
}

/** Rate limit per situs + IP (10 pertanyaan / 60 detik). Tanpa binding: tidak dibatasi. */
export async function chatAllowed(key: string): Promise<boolean> {
  const limiter = vars()['CHAT_RATE_LIMIT'];
  if (!hasMethod(limiter, 'limit')) return true;
  return (await (limiter as RateLimit).limit({ key })).success;
}
