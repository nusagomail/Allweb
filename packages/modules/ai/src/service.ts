/**
 * Pintu tunggal pemakaian AI (ADR 0028): cek layanan tersedia → modul `ai` situs menyala →
 * isian valid → kuota harian → panggil penyedia. Semua fitur AI (asisten admin, terjemahan,
 * chatbot) wajib lewat `runAi`, supaya saklar dan batas biaya berlaku di satu tempat.
 */
import { z } from 'zod';

import {
  AI_IMAGE_TYPES,
  fakeAiProvider,
  MAX_IMAGE_BYTES,
  MAX_PROMPT_CHARS,
  workersAiProvider,
  type AiBinding,
  type AiProvider,
  type AiRequest,
} from './provider';
import { addUsage, readQuota, type QuotaStatus, type QuotaStore } from './quota';

/** Nama fitur yang tercatat di log AI Gateway. */
export const AI_FEATURES = ['test', 'assistant', 'translate', 'chatbot'] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/** Batas atas kuota harian per situs yang boleh diset di konfigurasi. */
export const MAX_DAILY_LIMIT = 1000;

/** Variabel Worker yang dibaca (lihat wrangler.jsonc). */
export interface AiEnv {
  AI?: unknown;
  AI_GATEWAY_ID?: string | undefined;
  AI_DAILY_LIMIT?: string | undefined;
  AI_PROVIDER?: string | undefined;
  APP_ENV?: string | undefined;
}

export interface AiSetup {
  provider: AiProvider | null;
  gatewayId: string;
  dailyLimit: number;
}

const limitSchema = z.coerce.number().int().min(0).max(MAX_DAILY_LIMIT).catch(0);

const isBinding = (value: unknown): value is AiBinding =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { run?: unknown }).run === 'function';

/**
 * Tentukan penyedia dari env. Tanpa gateway, tanpa binding, atau kuota 0 → AI mati
 * (`provider: null`). Penyedia palsu hanya bisa dipakai saat `APP_ENV=test`.
 */
export function resolveAiSetup(env: AiEnv): AiSetup {
  const gatewayId = (env.AI_GATEWAY_ID ?? '').trim();
  const dailyLimit = limitSchema.parse(env.AI_DAILY_LIMIT ?? '0');
  if (env.APP_ENV === 'test' && env.AI_PROVIDER === 'fake') {
    return { provider: fakeAiProvider(), gatewayId: gatewayId || 'tes', dailyLimit };
  }
  if (gatewayId === '' || dailyLimit === 0 || !isBinding(env.AI)) {
    return { provider: null, gatewayId, dailyLimit };
  }
  return { provider: workersAiProvider(env.AI, gatewayId), gatewayId, dailyLimit };
}

export interface AiSite {
  id: string;
  modules: Record<string, unknown>;
}

/** Modul AI menyala untuk situs ini (`sites.modules.ai`). Default mati (ada biaya). */
export const aiModuleEnabled = (site: AiSite): boolean => site.modules['ai'] === true;

export type AiFailure = 'not_configured' | 'module_off' | 'invalid' | 'quota_exceeded' | 'failed';

export type AiRunResult =
  | { ok: true; text: string; model: string; quota: QuotaStatus }
  | { ok: false; reason: AiFailure; quota?: QuotaStatus };

/** Pesan sederhana untuk admin/pengunjung. */
export const AI_FAILURE_MESSAGES: Record<AiFailure, string> = {
  not_configured: 'Layanan AI belum aktif di lingkungan ini.',
  module_off: 'Fitur AI dimatikan untuk situs ini. Nyalakan di Pengaturan → Modul.',
  invalid: 'Isian kosong atau terlalu panjang untuk AI.',
  quota_exceeded: 'Batas pemakaian AI hari ini sudah habis. Coba lagi besok.',
  failed: 'AI sedang tidak bisa menjawab. Coba lagi sebentar lagi.',
};

export async function runAi(options: {
  setup: AiSetup;
  store: QuotaStore;
  site: AiSite;
  feature: AiFeature;
  request: AiRequest;
  now?: Date;
}): Promise<AiRunResult> {
  const { setup, store, site, feature, request } = options;
  const now = options.now ?? new Date();
  if (!setup.provider) return { ok: false, reason: 'not_configured' };
  if (!aiModuleEnabled(site)) return { ok: false, reason: 'module_off' };

  const total = request.messages.reduce((n, m) => n + m.content.length, 0);
  const hasUser = request.messages.some((m) => m.role === 'user' && m.content.trim() !== '');
  if (!hasUser || total > MAX_PROMPT_CHARS) return { ok: false, reason: 'invalid' };
  const { image } = request;
  if (
    image &&
    (!(AI_IMAGE_TYPES as readonly string[]).includes(image.mimeType) ||
      image.data.byteLength === 0 ||
      image.data.byteLength > MAX_IMAGE_BYTES)
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const before = await readQuota(store, site.id, setup.dailyLimit, now);
  if (before.remaining <= 0) return { ok: false, reason: 'quota_exceeded', quota: before };
  // Dihitung sebelum memanggil: permintaan yang gagal tetap memakan kuota (lebih aman soal biaya).
  const quota = await addUsage(store, site.id, setup.dailyLimit, now);
  try {
    const result = await setup.provider.generate(request, { siteId: site.id, feature });
    return { ok: true, text: result.text, model: result.model, quota };
  } catch (error) {
    // Jangan catat isi teks pengguna; cukup situs, fitur, dan jenis galat.
    console.error('ai.failed', {
      siteId: site.id,
      feature,
      error: error instanceof Error ? error.message : 'unknown',
    });
    return { ok: false, reason: 'failed', quota };
  }
}

/** Status untuk halaman admin. */
export async function aiStatus(
  setup: AiSetup,
  store: QuotaStore,
  site: AiSite,
  now: Date = new Date(),
): Promise<{
  configured: boolean;
  provider: AiProvider['name'] | null;
  moduleEnabled: boolean;
  quota: QuotaStatus;
}> {
  return {
    configured: setup.provider !== null,
    provider: setup.provider?.name ?? null,
    moduleEnabled: aiModuleEnabled(site),
    quota: await readQuota(store, site.id, setup.dailyLimit, now),
  };
}
