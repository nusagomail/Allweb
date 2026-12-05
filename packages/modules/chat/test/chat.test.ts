import {
  chatConversations,
  createSite,
  forSite,
  type Db,
  type SiteId,
  type SiteScope,
} from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  appendMessage,
  buildChatNotificationEmail,
  CHAT_PROTOCOL,
  countSiteConversations,
  deleteConversation,
  findVisitorConversation,
  getConversation,
  hashToken,
  isUnread,
  LIVE_CHAT_LIMITS,
  listMessages,
  listSiteConversations,
  markAgentRead,
  newVisitorToken,
  normalizeWhatsapp,
  parseClientMessage,
  readLiveChatSettings,
  setConversationStatus,
  startChatSchema,
  startConversation,
  takeRate,
  tokenFromProtocols,
  toWire,
  visitorProtocols,
  whatsappLink,
} from '../src';

let db: Db;
let dispose: () => Promise<void>;
let a: SiteScope;
let b: SiteScope;
let B: SiteId;

beforeAll(async () => {
  ({ db, dispose } = await createTestDb());
  const A = (await createSite(db, { slug: 'situs-a', name: 'A', status: 'active' })).id;
  B = (await createSite(db, { slug: 'situs-b', name: 'B', status: 'active' })).id;
  a = forSite(db, A);
  b = forSite(db, B);
});
afterAll(async () => {
  await dispose();
});

const start = (input: Record<string, unknown>) => startChatSchema.parse({ locale: 'id', ...input });

describe('validasi mulai percakapan', () => {
  it('membersihkan & membatasi isian', () => {
    const v = start({
      name: '  Budi\nSantoso ',
      email: '',
      message: '  Halo\u0007 kak \n',
      page: '//evil.com',
    });
    expect(v).toMatchObject({ name: 'Budi Santoso', message: 'Halo kak', page: '/' });
    expect(v.email).toBeUndefined();
    expect(start({ message: 'x', page: '/tentang' }).page).toBe('/tentang');
  });

  it('menolak pesan kosong, terlalu panjang, atau email salah', () => {
    expect(startChatSchema.safeParse({ locale: 'id', message: '   ' }).success).toBe(false);
    expect(
      startChatSchema.safeParse({ locale: 'id', message: 'a'.repeat(LIVE_CHAT_LIMITS.message + 1) })
        .success,
    ).toBe(false);
    expect(startChatSchema.safeParse({ locale: 'id', message: 'a', email: 'bukan' }).success).toBe(
      false,
    );
    expect(startChatSchema.safeParse({ locale: 'fr', message: 'a' }).success).toBe(false);
  });
});

describe('token pengunjung', () => {
  it('token acak 43 karakter, hanya hash yang disimpan', async () => {
    const t = newVisitorToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newVisitorToken()).not.toBe(t);
    expect(await hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('token dibaca dari subprotocol, bukan dari URL', () => {
    const t = newVisitorToken();
    expect(tokenFromProtocols(visitorProtocols(t).join(', '))).toBe(t);
    expect(tokenFromProtocols(`token.${t}`)).toBeNull(); // tanpa protokol chat
    expect(tokenFromProtocols(`${CHAT_PROTOCOL}, token.pendek`)).toBeNull();
    expect(tokenFromProtocols(null)).toBeNull();
  });
});

describe('percakapan (selalu per situs)', () => {
  it('mulai, cocokkan token, tambah pesan, tandai dibaca', async () => {
    const token = newVisitorToken();
    const conv = await startConversation(
      a,
      start({ name: 'Sari', message: 'Mau tanya harga', page: '/harga' }),
      await hashToken(token),
      new Date(1_000),
    );
    expect(conv).toMatchObject({
      origin: 'widget',
      messageCount: 1,
      lastPreview: 'Mau tanya harga',
    });
    expect(isUnread(conv)).toBe(true);

    expect(await findVisitorConversation(a, conv.id, token)).not.toBeNull();
    expect(await findVisitorConversation(a, conv.id, newVisitorToken())).toBeNull();
    // Situs lain tidak bisa melihat percakapan ini walau tahu ID & token.
    expect(await findVisitorConversation(b, conv.id, token)).toBeNull();
    expect(await appendMessage(b, conv.id, { sender: 'agent', body: 'x' })).toEqual({
      ok: false,
      reason: 'not_found',
    });

    const reply = await appendMessage(
      a,
      conv.id,
      { sender: 'agent', body: 'Halo Sari', agent: 'admin@contoh.test' },
      new Date(2_000),
    );
    expect(reply.ok).toBe(true);
    const after = await getConversation(a, conv.id);
    expect(after).toMatchObject({ messageCount: 2, lastSender: 'agent', lastPreview: 'Halo Sari' });
    expect(after && isUnread(after)).toBe(false); // admin membalas = sudah membaca

    await appendMessage(a, conv.id, { sender: 'visitor', body: 'Terima kasih' }, new Date(3_000));
    expect((await countSiteConversations(a)).unread).toBe(1);
    await markAgentRead(a, conv.id, new Date(4_000));
    expect((await countSiteConversations(a)).unread).toBe(0);

    const messages = await listMessages(a, conv.id);
    expect(messages.map((m) => [m.sender, m.body])).toEqual([
      ['visitor', 'Mau tanya harga'],
      ['agent', 'Halo Sari'],
      ['visitor', 'Terima kasih'],
    ]);
    // Email admin tidak ikut ke klien.
    const reply2 = messages[1];
    expect(reply2 && Object.keys(toWire(reply2))).toEqual(['id', 'sender', 'body', 'at']);
  });

  it('dialihkan dari chatbot: riwayat chatbot (maks 6) tersimpan sebelum pesan pertama', async () => {
    const transcript = Array.from({ length: 8 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'bot',
      text: `t${String(i)}`,
    }));
    const conv = await startConversation(
      a,
      start({ message: 'Saya mau bicara dengan admin', transcript }),
      'h'.repeat(64),
    );
    expect(conv.origin).toBe('bot');
    const messages = await listMessages(a, conv.id);
    expect(messages.map((m) => m.body)).toEqual([
      't2',
      't3',
      't4',
      't5',
      't6',
      't7',
      'Saya mau bicara dengan admin',
    ]);
    expect(messages[1]?.sender).toBe('bot');
  });

  it('percakapan ditutup / penuh menolak pesan baru; hapus ikut menghapus pesan', async () => {
    const conv = await startConversation(a, start({ message: 'halo' }), 'h'.repeat(64));
    expect(await setConversationStatus(b, conv.id, 'closed')).toBe(false);
    expect(await setConversationStatus(a, conv.id, 'closed')).toBe(true);
    expect(await appendMessage(a, conv.id, { sender: 'visitor', body: 'x' })).toEqual({
      ok: false,
      reason: 'closed',
    });
    expect((await listSiteConversations(a, 'closed')).map((c) => c.id)).toContain(conv.id);

    const full = await startConversation(a, start({ message: 'halo' }), 'h'.repeat(64));
    await a.update(chatConversations, {
      messageCount: LIVE_CHAT_LIMITS.messagesPerConversation,
    });
    expect(await appendMessage(a, full.id, { sender: 'visitor', body: 'x' })).toEqual({
      ok: false,
      reason: 'full',
    });

    expect(await deleteConversation(b, conv.id)).toBe(false);
    expect(await deleteConversation(a, conv.id)).toBe(true);
    expect(await listMessages(a, conv.id)).toEqual([]);
  });
});

describe('protokol WebSocket', () => {
  it('hanya menerima pesan sah', () => {
    expect(parseClientMessage('{"t":"send","body":" hai "}')).toEqual({ t: 'send', body: 'hai' });
    expect(parseClientMessage('{"t":"read"}')).toEqual({ t: 'read' });
    expect(parseClientMessage('{"t":"send","body":""}')).toBeNull();
    expect(parseClientMessage('{"t":"hapus"}')).toBeNull();
    expect(parseClientMessage('bukan json')).toBeNull();
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'send', body: 'a'.repeat(5000) }))).toBeNull();
  });

  it('pembatas laju per menit', () => {
    let state;
    for (let i = 0; i < 3; i++) {
      const r = takeRate(state, 3, 1000);
      expect(r.ok).toBe(true);
      state = r.state;
    }
    expect(takeRate(state, 3, 2000).ok).toBe(false);
    expect(takeRate(state, 3, 62_000).ok).toBe(true); // jendela baru
  });
});

describe('pengaturan, WhatsApp, email', () => {
  it('nomor WhatsApp dinormalkan & divalidasi', () => {
    expect(normalizeWhatsapp('0812-3456 7890')).toBe('6281234567890');
    expect(normalizeWhatsapp('+62 812 3456 7890')).toBe('6281234567890');
    expect(readLiveChatSettings({ liveChat: { whatsapp: '6281234567890' } })).toEqual({
      whatsapp: '6281234567890',
    });
    expect(readLiveChatSettings({ liveChat: { whatsapp: 'abc' } })).toEqual({});
    expect(whatsappLink('6281234567890', 'Halo & apa kabar')).toBe(
      'https://wa.me/6281234567890?text=Halo%20%26%20apa%20kabar',
    );
    expect(whatsappLink('javascript:alert(1)')).toBeNull();
  });

  it('email notifikasi tidak merender HTML pengunjung & aman dari header injection', () => {
    const email = buildChatNotificationEmail({
      siteName: 'Toko',
      from: 'noreply@contoh.test',
      to: 'pemilik@contoh.test',
      visitorName: 'Budi\r\nBcc: x@y.z',
      visitorEmail: 'budi@contoh.test',
      locale: 'id',
      pageUrl: 'https://contoh.test/',
      message: '<script>alert(1)</script>',
    });
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).not.toContain('<script>');
    expect(email.replyTo?.email).toBe('budi@contoh.test');
  });
});
