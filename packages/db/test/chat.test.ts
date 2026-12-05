import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  chatConversations,
  chatMessages,
  countUnreadChatsBySite,
  createSite,
  forSite,
  listChatInbox,
  newId,
  type SiteId,
} from '../src';
import { createTestDb } from './helpers';

let t: Awaited<ReturnType<typeof createTestDb>>;
let A: SiteId;
let B: SiteId;

beforeEach(async () => {
  t = await createTestDb();
  A = (await createSite(t.db, { slug: 'situs-a', name: 'A', status: 'active' })).id;
  B = (await createSite(t.db, { slug: 'situs-b', name: 'B', status: 'active' })).id;
});
afterEach(async () => {
  await t.dispose();
});

async function conversation(
  site: SiteId,
  at: number,
  extra: Partial<typeof chatConversations.$inferInsert> = {},
) {
  const id = newId();
  await forSite(t.db, site).insert(chatConversations, {
    id,
    locale: 'id',
    tokenHash: 'x'.repeat(64),
    lastMessageAt: new Date(at),
    ...extra,
  });
  return id;
}

describe('live chat (ADR 0033)', () => {
  it('pesan tidak bisa menempel ke percakapan situs lain (FK komposit)', async () => {
    const convA = await conversation(A, 1000);
    await forSite(t.db, A).insert(chatMessages, {
      id: newId(),
      conversationId: convA,
      sender: 'visitor',
      body: 'halo',
    });
    await expect(
      forSite(t.db, B).insert(chatMessages, {
        id: newId(),
        conversationId: convA,
        sender: 'visitor',
        body: 'menyusup',
      }),
    ).rejects.toThrow();
  });

  it('pengirim & status dibatasi CHECK', async () => {
    const conv = await conversation(A, 1000);
    await expect(
      forSite(t.db, A).insert(chatMessages, {
        id: newId(),
        conversationId: conv,
        // @ts-expect-error nilai tidak sah sengaja diuji
        sender: 'hacker',
        body: 'x',
      }),
    ).rejects.toThrow();
    // @ts-expect-error nilai tidak sah sengaja diuji
    await expect(conversation(A, 1000, { status: 'spam' })).rejects.toThrow();
  });

  it('menghapus percakapan ikut menghapus pesannya', async () => {
    const conv = await conversation(A, 1000);
    const scope = forSite(t.db, A);
    await scope.insert(chatMessages, {
      id: newId(),
      conversationId: conv,
      sender: 'visitor',
      body: 'a',
    });
    await scope.delete(chatConversations);
    expect(await scope.count(chatMessages)).toBe(0);
  });

  it('inbox gabungan & hitungan belum dibaca per situs', async () => {
    // A: 2 belum dibaca, 1 sudah dibaca, 1 ditutup (tidak dihitung).
    await conversation(A, 3000, { visitorLastAt: new Date(3000) });
    await conversation(A, 2000, { visitorLastAt: new Date(2000), agentReadAt: new Date(1000) });
    await conversation(A, 1000, { visitorLastAt: new Date(1000), agentReadAt: new Date(1500) });
    await conversation(A, 500, { visitorLastAt: new Date(500), status: 'closed' });
    // B: 1 belum dibaca. Tanpa pesan pengunjung = tidak dihitung.
    await conversation(B, 4000, { visitorLastAt: new Date(4000) });
    await conversation(B, 100);

    const unread = await countUnreadChatsBySite(t.db);
    expect(unread.get(A)).toBe(2);
    expect(unread.get(B)).toBe(1);

    const open = await listChatInbox(t.db, { status: 'open' });
    expect(open.map((c) => c.lastMessageAt.getTime())).toEqual([4000, 3000, 2000, 1000, 100]);
    expect(await listChatInbox(t.db, { status: 'closed' })).toHaveLength(1);
  });
});
