/**
 * Pesan masuk per situs untuk admin (ADR 0017). Semua query lewat `SiteScope` (`forSite`).
 * Inbox gabungan semua situs ada di `@allweb/db` (`listInboxMessages`, query platform).
 */
import {
  CONTACT_STATUSES,
  contactMessages,
  type ContactMessage,
  type ContactStatus,
  type SiteScope,
} from '@allweb/db';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';

/** `open` = baru + sudah dibaca (kotak masuk); `archived` = arsip. */
export type InboxView = 'open' | 'archived';
export const INBOX_LIMIT = 200;

const statusesFor = (view: InboxView): ContactStatus[] =>
  view === 'archived' ? ['archived'] : ['new', 'read'];

export async function listSiteMessages(
  scope: SiteScope,
  view: InboxView,
  limit = INBOX_LIMIT,
): Promise<ContactMessage[]> {
  return scope.findMany(contactMessages, inArray(contactMessages.status, statusesFor(view)), {
    orderBy: [desc(contactMessages.createdAt), desc(sql`rowid`)],
    limit,
  });
}

export async function countSiteMessages(scope: SiteScope): Promise<Record<ContactStatus, number>> {
  const counts = await Promise.all(
    CONTACT_STATUSES.map((s) => scope.count(contactMessages, eq(contactMessages.status, s))),
  );
  return Object.fromEntries(CONTACT_STATUSES.map((s, i) => [s, counts[i] ?? 0])) as Record<
    ContactStatus,
    number
  >;
}

export async function getMessage(scope: SiteScope, id: string): Promise<ContactMessage | null> {
  return scope.findFirst(contactMessages, eq(contactMessages.id, id));
}

/** Ubah status. `true` bila pesannya ada (dan milik situs ini). */
export async function setMessageStatus(
  scope: SiteScope,
  id: string,
  status: ContactStatus,
): Promise<boolean> {
  if (!(CONTACT_STATUSES as readonly string[]).includes(status)) return false;
  const rows = await scope.update(contactMessages, { status }, eq(contactMessages.id, id));
  return rows.length > 0;
}

/** Buka pesan: yang masih "baru" otomatis menjadi "sudah dibaca". */
export async function openMessage(scope: SiteScope, id: string): Promise<ContactMessage | null> {
  const message = await getMessage(scope, id);
  if (message?.status !== 'new') return message;
  const [read] = await scope.update(
    contactMessages,
    { status: 'read' },
    and(eq(contactMessages.id, id), eq(contactMessages.status, 'new')),
  );
  return read ?? { ...message, status: 'read' };
}

/** Hapus permanen. `true` bila ada yang dihapus. */
export async function deleteMessage(scope: SiteScope, id: string): Promise<boolean> {
  const rows = await scope.delete(contactMessages, eq(contactMessages.id, id));
  return rows.length > 0;
}
