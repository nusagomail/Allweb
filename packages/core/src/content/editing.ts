/**
 * Bagian bersama editor konten admin (halaman ADR 0015, artikel ADR 0016):
 * hasil validasi, helper Zod, dan token pratinjau.
 */
import { pages, posts, previewTokens, type Locale, type SiteScope } from '@allweb/db';
import { eq, lt } from 'drizzle-orm';
import { z } from 'zod';

export interface FieldIssue {
  /** Nama field (mis. `title`, `blocks.2.data.heading`); kosong = masalah umum. */
  path: string;
  message: string;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: FieldIssue[] };

export const zodIssues = (err: z.ZodError, prefix = ''): FieldIssue[] =>
  err.issues.map((i) => ({
    path: [prefix, ...i.path.map(String)].filter(Boolean).join('.'),
    message: i.message,
  }));

export const failure = (message: string, path = ''): { ok: false; issues: FieldIssue[] } => ({
  ok: false,
  issues: [{ path, message }],
});

/** Teks satu baris (tanpa baris baru), di-trim. */
export const oneLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\r\n]*$/, 'Tidak boleh berisi baris baru');

/** Kosong → null (kolom opsional). */
export const optionalText = (schema: z.ZodString) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), schema.nullable());

/**
 * Nilai `<input type="datetime-local">` ("2026-12-10T09:00") pada zona waktu dengan selisih
 * tetap dari UTC (WIB = +420 menit, tanpa musim panas) → Date. Format salah → null.
 */
export function parseLocalDateTime(value: string, offsetMinutes: number): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const utc = Date.UTC(y, mo - 1, d, h, mi);
  const check = new Date(utc);
  // Tolak tanggal yang "digulung" (mis. 31 Februari).
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  return new Date(utc - offsetMinutes * 60_000);
}

/** Kebalikan `parseLocalDateTime`: Date → "YYYY-MM-DDTHH:mm" di zona itu. */
export function formatLocalDateTime(date: Date, offsetMinutes: number): string {
  return new Date(date.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 16);
}

// ---- Token pratinjau -----------------------------------------------------------

export const PREVIEW_TTL_MS = 15 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface PreviewTarget {
  kind: 'page' | 'post';
  id: string;
  locale: Locale;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Buat token pratinjau (32 byte acak, base64url) untuk halaman atau artikel situs ini.
 * Token kedaluwarsa situs ini ikut dibersihkan. Konten tidak ada → null.
 */
export async function createPreviewToken(
  scope: SiteScope,
  target: PreviewTarget,
  now: Date,
): Promise<string | null> {
  const exists =
    target.kind === 'page'
      ? await scope.findFirst(pages, eq(pages.id, target.id))
      : await scope.findFirst(posts, eq(posts.id, target.id));
  if (!exists) return null;
  await scope.delete(previewTokens, lt(previewTokens.expiresAt, now));
  const token = randomToken();
  await scope.insert(previewTokens, {
    tokenHash: await sha256Hex(token),
    pageId: target.kind === 'page' ? target.id : null,
    postId: target.kind === 'post' ? target.id : null,
    locale: target.locale,
    expiresAt: new Date(now.getTime() + PREVIEW_TTL_MS),
  });
  return token;
}

/** Token → sasaran pratinjau. Salah / kedaluwarsa / milik situs lain → null. */
export async function readPreviewToken(
  scope: SiteScope,
  token: string,
  now: Date,
): Promise<PreviewTarget | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const row = await scope.findFirst(
    previewTokens,
    eq(previewTokens.tokenHash, await sha256Hex(token)),
  );
  if (!row || row.expiresAt <= now) return null;
  if (row.pageId) return { kind: 'page', id: row.pageId, locale: row.locale };
  if (row.postId) return { kind: 'post', id: row.postId, locale: row.locale };
  return null;
}
