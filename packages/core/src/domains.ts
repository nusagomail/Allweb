/**
 * Domain per situs (BLUEPRINT §5 & §12, ADR 0018). Admin hanya mencatat hostname di tabel
 * `domains`; menyambungkan domain ke Worker (Custom Domain di Cloudflare) dilakukan pemilik
 * mengikuti checklist. `checkDomain` memeriksa apakah domain sudah sampai ke situs ini.
 */
import {
  domains,
  findSiteByHostname,
  hostnameSchema,
  type Db,
  type Domain,
  type SiteScope,
} from '@allweb/db';
import { asc, desc, eq } from 'drizzle-orm';

import { failure, type ValidationResult } from './content/editing';

/** Path di situs publik yang menjawab id situs pemilik hostname (dipakai `checkDomain`). */
export const DOMAIN_CHECK_PATH = '/.well-known/allweb-site';

export async function listDomains(scope: SiteScope): Promise<Domain[]> {
  return scope.findMany(domains, undefined, {
    orderBy: [desc(domains.isPrimary), asc(domains.hostname)],
  });
}

/** Normalisasi isian pemilik: buang skema, path, port, titik akhir; huruf kecil. */
export function normalizeHostnameInput(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

/** Validasi hostname baru untuk situs (tanpa menyimpan). */
export async function validateNewDomain(db: Db, input: string): Promise<ValidationResult<string>> {
  const raw = normalizeHostnameInput(input);
  const parsed = hostnameSchema.safeParse(raw);
  if (!parsed.success || !raw.includes('.')) {
    return failure('Nama domain tidak valid (contoh: tokoanda.com)', 'hostname');
  }
  if (parsed.data.startsWith('www.')) {
    return failure(
      'Tulis tanpa "www." (contoh: tokoanda.com). Alamat www otomatis dialihkan.',
      'hostname',
    );
  }
  const owner = await findSiteByHostname(db, parsed.data);
  if (owner) return failure(`Domain ini sudah dipakai situs “${owner.name}”`, 'hostname');
  return { ok: true, value: parsed.data };
}

/** Tambah domain. Domain pertama situs otomatis menjadi domain utama. */
export async function addDomain(
  db: Db,
  scope: SiteScope,
  input: string,
): Promise<ValidationResult<Domain>> {
  const valid = await validateNewDomain(db, input);
  if (!valid.ok) return valid;
  const isPrimary = (await scope.count(domains)) === 0;
  try {
    const [row] = await scope.insert(domains, {
      id: crypto.randomUUID(),
      hostname: valid.value,
      isPrimary,
    });
    return row ? { ok: true, value: row } : failure('Gagal menyimpan domain');
  } catch {
    // Unik global: bisa kalah balapan dengan penyimpanan lain.
    return failure('Domain ini sudah dipakai', 'hostname');
  }
}

/** Jadikan domain utama (URL kanonik, sitemap). `null` bila domain bukan milik situs. */
export async function setPrimaryDomain(scope: SiteScope, id: string): Promise<Domain | null> {
  const target = await scope.findFirst(domains, eq(domains.id, id));
  if (!target) return null;
  if (target.isPrimary) return target;
  // Indeks unik parsial: lepas domain utama lama dulu.
  await scope.update(domains, { isPrimary: false }, eq(domains.isPrimary, true));
  const [row] = await scope.update(domains, { isPrimary: true }, eq(domains.id, id));
  return row ?? null;
}

/**
 * Hapus domain. Bila yang dihapus domain utama, domain lain (urutan abjad) menjadi utama.
 * Mengembalikan domain yang dihapus, atau `null` bila tidak ada.
 */
export async function removeDomain(scope: SiteScope, id: string): Promise<Domain | null> {
  const [removed] = await scope.delete(domains, eq(domains.id, id));
  if (!removed) return null;
  if (removed.isPrimary) {
    const [next] = await scope.findMany(domains, undefined, {
      orderBy: [asc(domains.hostname)],
      limit: 1,
    });
    if (next) await scope.update(domains, { isPrimary: true }, eq(domains.id, next.id));
  }
  return removed;
}

export type DomainCheck =
  /** Domain sampai ke Worker situs dan dikenali sebagai situs ini. */
  | { status: 'connected' }
  /** Domain menjawab, tetapi bukan dari platform ini (DNS/Custom Domain belum diatur). */
  | { status: 'other'; httpStatus: number }
  /** Tidak bisa dihubungi (DNS belum ada, sertifikat belum siap, atau timeout). */
  | { status: 'unreachable' };

/** Cek apakah `https://<hostname>` sudah dilayani Worker situs ini. */
export async function checkDomain(
  hostname: string,
  siteId: string,
  fetcher: typeof fetch = fetch,
  timeoutMs = 5000,
): Promise<DomainCheck> {
  try {
    const res = await fetcher(`https://${hostname}${DOMAIN_CHECK_PATH}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = res.ok ? (await res.text()).trim() : '';
    return body === siteId ? { status: 'connected' } : { status: 'other', httpStatus: res.status };
  } catch {
    return { status: 'unreachable' };
  }
}
