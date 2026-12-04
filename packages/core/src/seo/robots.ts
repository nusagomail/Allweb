/**
 * robots.txt dinamis per domain (BLUEPRINT §9).
 * Daftar robot AI diperbarui berkala; sumber: dokumentasi resmi masing-masing penyedia.
 */
import type { AiBotPolicy } from './settings';

/** Robot yang mengumpulkan konten untuk MELATIH model AI. */
export const AI_TRAINING_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'anthropic-ai',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'Bytespider',
  'meta-externalagent',
  'Amazonbot',
  'cohere-training-data-crawler',
  'Diffbot',
  'omgili',
] as const;

/** Robot AI yang MENCARI/MENGAMBIL halaman untuk menjawab & mengutip (bawa pengunjung). */
export const AI_SEARCH_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'DuckAssistBot',
] as const;

/** Path yang tidak perlu dirayapi (endpoint, bukan halaman). */
const PRIVATE_PATHS = ['/api/', '/preview/'];

export interface RobotsInput {
  /** Origin kanonik, mis. `https://contoh.id`. */
  origin: string;
  policy: AiBotPolicy;
  /** `false` untuk staging/preview: semua robot dilarang. */
  indexable: boolean;
}

export function robotsTxt({ origin, policy, indexable }: RobotsInput): string {
  if (!indexable) return 'User-agent: *\nDisallow: /\n';

  const groups: string[] = [];
  const blocked =
    policy === 'allow'
      ? []
      : policy === 'block'
        ? [...AI_TRAINING_BOTS, ...AI_SEARCH_BOTS]
        : [...AI_TRAINING_BOTS];
  if (blocked.length > 0) {
    groups.push(`${blocked.map((ua) => `User-agent: ${ua}`).join('\n')}\nDisallow: /`);
  }
  groups.push(
    ['User-agent: *', 'Allow: /', ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`)].join('\n'),
  );
  return `${groups.join('\n\n')}\n\nSitemap: ${origin}/sitemap.xml\n`;
}
