/**
 * Query LINTAS-TENANT (platform). Ini satu-satunya tempat yang boleh membaca
 * tabel tanpa filter site_id: tabel `sites` itu sendiri dan pencarian domain
 * untuk tenant resolver. Semua query konten wajib lewat `forSite()`.
 */
import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';

import type { Db } from './client';
import { newId, type SiteId } from './ids';
import {
  auditLog,
  chatConversations,
  contactMessages,
  domains,
  orders,
  sites,
  type AuditLogEntry,
  type ChatConversation,
  type ChatStatus,
  type ContactMessage,
  type Site,
} from './schema';
import {
  auditInputSchema,
  createSiteInputSchema,
  hostnameSchema,
  updateSiteInputSchema,
  type AuditInput,
  type CreateSiteInput,
  type UpdateSiteInput,
} from './validation';

/** Cari situs pemilik hostname. Mengembalikan null jika tidak terdaftar. */
export async function findSiteByHostname(db: Db, hostname: string): Promise<Site | null> {
  const parsed = hostnameSchema.safeParse(hostname);
  if (!parsed.success) return null;

  const rows = await db
    .select({ site: sites })
    .from(domains)
    .innerJoin(sites, eq(domains.siteId, sites.id))
    .where(eq(domains.hostname, parsed.data))
    .limit(1);
  return rows[0]?.site ?? null;
}

/** Hostname utama situs (`domains.is_primary`), untuk URL kanonik. */
export async function findPrimaryHostname(db: Db, siteId: SiteId): Promise<string | null> {
  const rows = await db
    .select({ hostname: domains.hostname })
    .from(domains)
    .where(and(eq(domains.siteId, siteId), eq(domains.isPrimary, true)))
    .limit(1);
  return rows[0]?.hostname ?? null;
}

export async function getSiteById(db: Db, siteId: SiteId): Promise<Site | null> {
  const rows = await db.select().from(sites).where(eq(sites.id, siteId)).limit(1);
  return rows[0] ?? null;
}

/** Situs berdasarkan slug (URL admin `/sites/<slug>/`). */
export async function getSiteBySlug(db: Db, slug: string): Promise<Site | null> {
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) return null;
  const rows = await db.select().from(sites).where(eq(sites.slug, slug)).limit(1);
  return rows[0] ?? null;
}

/** Hostname utama semua situs (kartu "Semua situs" di admin). */
export async function listPrimaryHostnames(db: Db): Promise<Map<SiteId, string>> {
  const rows = await db
    .select({ siteId: domains.siteId, hostname: domains.hostname })
    .from(domains)
    .where(eq(domains.isPrimary, true));
  return new Map(rows.map((r) => [r.siteId, r.hostname]));
}

export async function listSites(db: Db): Promise<Site[]> {
  return db.select().from(sites).orderBy(asc(sites.name));
}

/** Buat situs baru (input divalidasi Zod). */
export async function createSite(db: Db, input: CreateSiteInput): Promise<Site> {
  const data = createSiteInputSchema.parse(input);
  const [site] = await db
    .insert(sites)
    .values({ id: newId() as SiteId, ...data })
    .returning();
  if (!site) throw new Error('Gagal membuat situs');
  return site;
}

/**
 * Ubah situs (pengaturan admin, ADR 0017). Input divalidasi Zod. Bahasa utama yang baru
 * harus termasuk bahasa aktif (dicek juga terhadap nilai yang sudah tersimpan).
 * Mengembalikan null bila situs tidak ada.
 */
export async function updateSite(db: Db, id: SiteId, input: UpdateSiteInput): Promise<Site | null> {
  const data = updateSiteInputSchema.parse(input);
  const current = await getSiteById(db, id);
  if (!current) return null;
  const enabled = data.enabledLocales ?? current.enabledLocales;
  const defaultLocale = data.defaultLocale ?? current.defaultLocale;
  if (!enabled.includes(defaultLocale)) throw new Error('Bahasa utama harus termasuk bahasa aktif');
  const [site] = await db
    .update(sites)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(sites.id, id))
    .returning();
  return site ?? null;
}

/** Semua hostname milik situs (untuk membersihkan cache tenant setelah pengaturan berubah). */
export async function listSiteHostnames(db: Db, siteId: SiteId): Promise<string[]> {
  const rows = await db
    .select({ hostname: domains.hostname })
    .from(domains)
    .where(eq(domains.siteId, siteId));
  return rows.map((r) => r.hostname);
}

/**
 * Catat satu perubahan dari admin. `siteId: null` = aksi tingkat platform (mis. membuat situs).
 * Input divalidasi Zod; baris audit tidak pernah diubah atau dihapus oleh aplikasi.
 */
export async function recordAudit(db: Db, input: AuditInput): Promise<AuditLogEntry> {
  const data = auditInputSchema.parse(input);
  const [row] = await db
    .insert(auditLog)
    .values({ id: newId(), ...data })
    .returning();
  if (!row) throw new Error('Gagal mencatat audit');
  return row;
}

export interface AuditListOptions {
  /** `undefined` = semua situs + platform; `null` = hanya aksi platform; id = satu situs. */
  siteId?: SiteId | null;
  limit?: number;
}

/** Aktivitas terbaru (terbaru dulu). Lintas tenant: dipakai tampilan "Semua situs" di admin. */
export async function listAuditLog(
  db: Db,
  options: AuditListOptions = {},
): Promise<AuditLogEntry[]> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const where =
    options.siteId === undefined
      ? undefined
      : options.siteId === null
        ? isNull(auditLog.siteId)
        : eq(auditLog.siteId, options.siteId);
  return (
    db
      .select()
      .from(auditLog)
      .where(where)
      // rowid = urutan sisip; pemecah seri untuk baris di milidetik yang sama.
      .orderBy(desc(auditLog.createdAt), desc(sql`rowid`))
      .limit(limit)
  );
}

// ---- Inbox gabungan (ADR 0017) ---------------------------------------------------

/**
 * Pesan kontak dari SEMUA situs (terbaru dulu) untuk inbox gabungan admin. Satu-satunya
 * tempat pesan dibaca lintas situs; aksi (baca/arsip/hapus) tetap lewat `forSite`.
 */
export async function listInboxMessages(
  db: Db,
  options: { view: 'open' | 'archived'; limit?: number },
): Promise<ContactMessage[]> {
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 200);
  const statuses =
    options.view === 'archived' ? ['archived' as const] : ['new' as const, 'read' as const];
  return db
    .select()
    .from(contactMessages)
    .where(inArray(contactMessages.status, statuses))
    .orderBy(desc(contactMessages.createdAt), desc(sql`rowid`))
    .limit(limit);
}

/** Jumlah pesan baru (belum dibaca) per situs. Situs tanpa pesan baru tidak ada di map. */
export async function countNewMessagesBySite(db: Db): Promise<Map<SiteId, number>> {
  const rows = await db
    .select({ siteId: contactMessages.siteId, n: sql<number>`count(*)` })
    .from(contactMessages)
    .where(eq(contactMessages.status, 'new'))
    .groupBy(contactMessages.siteId);
  return new Map(rows.map((r) => [r.siteId, r.n]));
}

/** Syarat "belum dibaca admin": masih terbuka & ada pesan pengunjung setelah terakhir dibaca. */
const chatUnread = sql`${chatConversations.status} = 'open' AND ${chatConversations.visitorLastAt} IS NOT NULL AND ${chatConversations.visitorLastAt} > coalesce(${chatConversations.agentReadAt}, 0)`;

/** Inbox live chat gabungan semua situs (ADR 0033), terbaru di atas. */
export async function listChatInbox(
  db: Db,
  options: { status: ChatStatus; limit?: number },
): Promise<ChatConversation[]> {
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 200);
  return db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.status, options.status))
    .orderBy(desc(chatConversations.lastMessageAt), desc(sql`rowid`))
    .limit(limit);
}

/** Jumlah percakapan live chat yang belum dibaca admin, per situs. */
export async function countUnreadChatsBySite(db: Db): Promise<Map<SiteId, number>> {
  const rows = await db
    .select({ siteId: chatConversations.siteId, n: sql<number>`count(*)` })
    .from(chatConversations)
    .where(chatUnread)
    .groupBy(chatConversations.siteId);
  return new Map(rows.map((r) => [r.siteId, r.n]));
}

/**
 * Situs yang punya pesanan menunggu bayar yang sudah lewat batas (ADR 0038). Hanya id situs:
 * penutupan pesanan sendiri tetap lewat `forSite` di modul toko.
 */
export async function listSitesWithOverdueOrders(db: Db, now: Date): Promise<SiteId[]> {
  const rows = await db
    .selectDistinct({ siteId: orders.siteId })
    .from(orders)
    .where(and(eq(orders.status, 'pending_payment'), lt(orders.expiresAt, now)));
  return rows.map((r) => r.siteId);
}
