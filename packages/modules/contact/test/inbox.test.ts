import {
  contactMessages,
  countNewMessagesBySite,
  createSite,
  forSite,
  listInboxMessages,
  newId,
  type Db,
  type SiteId,
  type SiteScope,
} from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  countSiteMessages,
  deleteMessage,
  getMessage,
  listSiteMessages,
  openMessage,
  setMessageStatus,
} from '../src';

let db: Db;
let dispose: () => Promise<void>;
let A: SiteId;
let B: SiteId;
let a: SiteScope;
let b: SiteScope;

async function add(
  scope: SiteScope,
  name: string,
  minutesAgo: number,
  status: 'new' | 'read' | 'archived' = 'new',
) {
  const id = newId();
  await scope.insert(contactMessages, {
    id,
    name,
    email: `${name.toLowerCase()}@example.com`,
    message: `Pesan dari ${name}`,
    status,
    createdAt: new Date(Date.UTC(2026, 11, 4) - minutesAgo * 60_000),
  });
  return id;
}

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  dispose = t.dispose;
  A = (await createSite(db, { slug: 'situs-a', name: 'A', status: 'active' })).id;
  B = (await createSite(db, { slug: 'situs-b', name: 'B', status: 'active' })).id;
  a = forSite(db, A);
  b = forSite(db, B);
});
afterAll(async () => {
  await dispose();
});

describe('pesan masuk per situs', () => {
  it('kotak masuk = baru + dibaca (terbaru dulu); arsip terpisah; buka → dibaca', async () => {
    const lama = await add(a, 'Lama', 60, 'read');
    const baru = await add(a, 'Baru', 5);
    const arsip = await add(a, 'Arsip', 30, 'archived');
    await add(b, 'Lain', 1);

    expect((await listSiteMessages(a, 'open')).map((m) => m.id)).toEqual([baru, lama]);
    expect((await listSiteMessages(a, 'archived')).map((m) => m.id)).toEqual([arsip]);
    expect(await countSiteMessages(a)).toEqual({ new: 1, read: 1, archived: 1 });

    expect((await openMessage(a, baru))?.status).toBe('read');
    expect((await getMessage(a, baru))?.status).toBe('read');
    // Pesan situs lain tidak terlihat / tidak bisa diubah.
    expect(await openMessage(b, baru)).toBeNull();
    expect(await setMessageStatus(b, baru, 'archived')).toBe(false);
    expect(await deleteMessage(b, baru)).toBe(false);

    expect(await setMessageStatus(a, baru, 'archived')).toBe(true);
    expect(await setMessageStatus(a, baru, 'bukan' as 'new')).toBe(false);
    expect(await deleteMessage(a, arsip)).toBe(true);
    expect((await listSiteMessages(a, 'archived')).map((m) => m.id)).toEqual([baru]);
  });

  it('inbox gabungan (platform): semua situs, hitungan pesan baru per situs', async () => {
    const open = await listInboxMessages(db, { view: 'open' });
    expect(new Set(open.map((m) => m.siteId))).toEqual(new Set([A, B]));
    expect(open.every((m) => m.status !== 'archived')).toBe(true);
    const counts = await countNewMessagesBySite(db);
    expect(counts.get(B)).toBe(1);
    expect(counts.has(A)).toBe(false);
  });
});
