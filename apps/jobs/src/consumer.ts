/**
 * Proses satu pesan "perbarui index" (ADR 0031). Semua ketergantungan disuntikkan supaya
 * alurnya bisa dites tanpa Cloudflare.
 */
import type { Locale } from '@allweb/core';
import {
  aiModuleEnabled,
  indexContent,
  indexJobSchema,
  queueDelaySeconds,
  type Embedder,
  type IndexJob,
  type IndexOutcome,
  type VectorStore,
} from '@allweb/module-ai';

import type { ContentState } from './source';

export interface IndexSite {
  id: string;
  modules: Record<string, unknown>;
  enabledLocales: string[];
}

export interface IndexDeps<S extends IndexSite> {
  getSite(siteId: string): Promise<S | null>;
  content(site: S, job: IndexJob): Promise<ContentState>;
  embedder: Embedder;
  store: VectorStore;
  /** Kirim ulang pesan dengan penundaan (artikel terjadwal). */
  requeue(job: IndexJob, delaySeconds: number): Promise<void>;
  now: Date;
}

export type IndexResult =
  | { status: 'invalid' }
  | { status: 'skipped'; reason: 'site_missing' | 'module_off' }
  | { status: 'requeued'; delaySeconds: number }
  | { status: 'indexed'; outcome: IndexOutcome };

export async function processIndexMessage<S extends IndexSite>(
  body: unknown,
  deps: IndexDeps<S>,
): Promise<IndexResult> {
  const parsed = indexJobSchema.safeParse(body);
  if (!parsed.success) return { status: 'invalid' };
  const job = parsed.data;
  const site = await deps.getSite(job.siteId);
  if (!site) return { status: 'skipped', reason: 'site_missing' };
  // Modul AI mati = situs tidak memakai chatbot; index tidak dibuat (hemat biaya).
  if (!aiModuleEnabled(site)) return { status: 'skipped', reason: 'module_off' };

  const state = await deps.content(site, job);
  if (state.kind === 'scheduled') {
    const delaySeconds = queueDelaySeconds(state.at, deps.now);
    await deps.requeue(job, delaySeconds);
    return { status: 'requeued', delaySeconds };
  }
  const outcome = await indexContent({
    job,
    locales: site.enabledLocales,
    load: (locale) =>
      state.kind === 'present' ? state.load(locale as Locale) : Promise.resolve(null),
    embedder: deps.embedder,
    store: deps.store,
  });
  return { status: 'indexed', outcome };
}
