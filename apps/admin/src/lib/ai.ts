import { aiModuleEnabled, resolveAiSetup, type AiSetup, type AiSite } from '@allweb/module-ai';
import { env } from 'cloudflare:workers';

/**
 * Penyedia AI admin dari env Worker (ADR 0028). Production: mati (gateway kosong). Staging &
 * preview: Workers AI lewat gateway `allweb-staging`. Tes E2E: penyedia palsu (`APP_ENV=test`).
 */
export function aiSetup(): AiSetup {
  const vars = env as unknown as Record<string, unknown>;
  const str = (k: string): string | undefined => {
    const v = vars[k];
    return typeof v === 'string' ? v : undefined;
  };
  return resolveAiSetup({
    AI: vars['AI'],
    AI_GATEWAY_ID: str('AI_GATEWAY_ID'),
    AI_DAILY_LIMIT: str('AI_DAILY_LIMIT'),
    AI_PROVIDER: str('AI_PROVIDER'),
    APP_ENV: str('APP_ENV'),
  });
}

/** URL asisten AI untuk editor; `null` bila AI mati (lingkungan atau situs). */
export function assistUrl(site: AiSite & { slug: string }): string | null {
  return aiSetup().provider && aiModuleEnabled(site) ? `/api/sites/${site.slug}/ai/assist` : null;
}
