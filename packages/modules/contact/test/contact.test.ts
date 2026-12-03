import { contactMessages, forSite, toSiteId, type Db } from '@allweb/db';
import { createTestDb } from '@allweb/db/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildNotificationEmail,
  CONTACT_FIELDS,
  contactRedirectPath,
  parseContactForm,
  readContactSettings,
  submitContact,
  TURNSTILE_TEST_KEYS,
  TURNSTILE_VERIFY_URL,
  verifyTurnstile,
  type ContactDeps,
  type NotificationEmail,
} from '../src';

const A = toSiteId('00000000-0000-4000-8000-00000000000a');
const B = toSiteId('00000000-0000-4000-8000-00000000000b');

function form(overrides: Record<string, string | undefined> = {}): FormData {
  const values: Record<string, string | undefined> = {
    [CONTACT_FIELDS.name]: 'Budi',
    [CONTACT_FIELDS.email]: 'budi@example.com',
    [CONTACT_FIELDS.phone]: '',
    [CONTACT_FIELDS.message]: 'Halo, saya mau tanya harga.',
    [CONTACT_FIELDS.honeypot]: '',
    [CONTACT_FIELDS.returnTo]: '/en/tentang',
    [CONTACT_FIELDS.formId]: 'kontak',
    [CONTACT_FIELDS.locale]: 'en',
    [CONTACT_FIELDS.turnstile]: TURNSTILE_TEST_KEYS.dummyToken,
    ...overrides,
  };
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) if (v !== undefined) f.set(k, v);
  return f;
}

describe('parseContactForm', () => {
  it('menerima form lengkap; telepon kosong = tidak ada', () => {
    const r = parseContactForm(form());
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.data).toMatchObject({ name: 'Budi', email: 'budi@example.com', locale: 'en' });
    expect(r.data.phone).toBeUndefined();
    expect(r.target).toEqual({ returnTo: '/en/tentang', formId: 'kontak' });
  });

  it('honeypot terisi = bot', () => {
    expect(parseContactForm(form({ [CONTACT_FIELDS.honeypot]: 'http://spam' })).kind).toBe('bot');
  });

  it('menolak email/pesan tidak valid dan menyebut field-nya', () => {
    const r = parseContactForm(form({ email: 'bukan-email', message: '   ' }));
    expect(r).toMatchObject({ kind: 'invalid', fields: ['email', 'message'] });
  });

  it('token Turnstile kosong = captcha', () => {
    expect(parseContactForm(form({ [CONTACT_FIELDS.turnstile]: undefined })).kind).toBe('captcha');
  });

  it.each(['//evil.example/x', 'https://evil.example', '/a b', '/\\evil', '', 'tentang'])(
    'return_to %j yang tidak aman diganti "/"',
    (returnTo) => {
      expect(parseContactForm(form({ return_to: returnTo })).target.returnTo).toBe('/');
    },
  );

  it('form_id aneh diabaikan', () => {
    expect(parseContactForm(form({ form_id: '"><script>' })).target.formId).toBeNull();
  });
});

describe('verifyTurnstile', () => {
  it('kunci uji: lulus hanya dengan token dummy, tanpa jaringan', async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const pass = TURNSTILE_TEST_KEYS.secretPass;
    expect(
      await verifyTurnstile({ secret: pass, token: 'XXXX.DUMMY.TOKEN.XXXX', fetch: fetchSpy }),
    ).toBe(true);
    expect(await verifyTurnstile({ secret: pass, token: 'lain', fetch: fetchSpy })).toBe(false);
    expect(
      await verifyTurnstile({
        secret: TURNSTILE_TEST_KEYS.secretFail,
        token: 'x',
        fetch: fetchSpy,
      }),
    ).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('secret sungguhan: bertanya ke siteverify', async () => {
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ success: true, 'error-codes': [] })),
    );
    const ok = await verifyTurnstile({
      secret: 's3cret',
      token: 't',
      remoteIp: '1.2.3.4',
      fetch: fetchSpy,
    });
    expect(ok).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe(TURNSTILE_VERIFY_URL);
    const body = init?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    if (body instanceof URLSearchParams) {
      expect(Object.fromEntries(body)).toEqual({
        secret: 's3cret',
        response: 't',
        remoteip: '1.2.3.4',
      });
    }
  });

  it('gagal jaringan / jawaban aneh = ditolak', async () => {
    const boom = vi.fn<typeof fetch>(() => Promise.reject(new Error('down')));
    const weird = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ ok: 1 })));
    const err = vi.fn<typeof fetch>(() => Promise.resolve(new Response('x', { status: 500 })));
    for (const f of [boom, weird, err]) {
      expect(await verifyTurnstile({ secret: 's', token: 't', fetch: f })).toBe(false);
    }
  });
});

describe('email pemberitahuan', () => {
  it('isi pengunjung di-escape dan subjek satu baris', () => {
    const email = buildNotificationEmail({
      siteName: 'Demo A',
      from: 'noreply@contoh.id',
      to: 'pemilik@contoh.id',
      pageUrl: 'https://a.test/tentang',
      message: {
        name: 'Eve\r\nBcc: x@evil.test',
        email: 'eve@example.com',
        phone: undefined,
        message: '<script>alert(1)</script>\nbaris 2',
        locale: 'id',
      },
    });
    expect(email.subject).toBe('[Demo A] Pesan baru dari Eve Bcc: x@evil.test');
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.replyTo).toEqual({ name: 'Eve Bcc: x@evil.test', email: 'eve@example.com' });
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.text).toContain('<script>alert(1)</script>\nbaris 2');
    expect(email.text).not.toContain('Telepon');
  });

  it('pengaturan situs dibaca aman', () => {
    expect(readContactSettings({ contact: { notifyEmail: 'a@b.co' } })).toEqual({
      notifyEmail: 'a@b.co',
    });
    expect(readContactSettings({ contact: { notifyEmail: 'bukan' } })).toEqual({});
    expect(readContactSettings({})).toEqual({});
  });
});

describe('submitContact (D1 sungguhan)', () => {
  let db: Db;
  let dispose: () => Promise<void>;
  let sent: NotificationEmail[];
  let deferred: Promise<unknown>[];

  beforeAll(async () => {
    const t = await createTestDb();
    db = t.db;
    dispose = t.dispose;
    await t.d1.exec(
      `INSERT INTO sites (id, slug, name, status) VALUES ('${A}', 'a', 'Demo A', 'active'), ('${B}', 'b', 'Demo B', 'active');`,
    );
  });
  afterAll(async () => {
    await dispose();
  });
  beforeEach(async () => {
    sent = [];
    deferred = [];
    await db.delete(contactMessages);
  });

  const deps = (over: Partial<ContactDeps> = {}): ContactDeps => ({
    scope: forSite(db, A),
    site: { name: 'Demo A' },
    siteId: A,
    turnstileSecret: TURNSTILE_TEST_KEYS.secretPass,
    remoteIp: '203.0.113.9',
    notifier: {
      from: 'noreply@contoh.id',
      to: 'pemilik@contoh.id',
      send: (e) => {
        sent.push(e);
        return Promise.resolve();
      },
    },
    defer: (p) => deferred.push(p),
    origin: 'https://a.test',
    ...over,
  });

  it('menyimpan pesan ke situs yang benar dan mengirim email', async () => {
    const r = await submitContact(form({ phone: '+62 812-3456-7890' }), deps());
    await Promise.all(deferred);
    expect(r.status).toBe('sent');
    expect(contactRedirectPath(r)).toBe('/en/tentang?contact=sent&form=kontak#kontak');

    const rows = await forSite(db, A).findMany(contactMessages);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: r.id,
      name: 'Budi',
      phone: '+62 812-3456-7890',
      status: 'new',
      meta: { locale: 'en', page: '/en/tentang' },
    });
    // Tanpa IP mentah.
    expect(JSON.stringify(rows[0]?.meta)).not.toContain('203.0.113.9');
    expect(await forSite(db, B).findMany(contactMessages)).toHaveLength(0);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe('pemilik@contoh.id');
    expect(sent[0]?.text).toContain('https://a.test/en/tentang');
  });

  it('bot (honeypot) tampak berhasil tetapi tidak disimpan', async () => {
    const r = await submitContact(form({ website: 'spam' }), deps());
    expect(r.status).toBe('sent');
    expect(await forSite(db, A).count(contactMessages)).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('rate limit memakai kunci situs+IP dan menolak saat habis', async () => {
    const keys: string[] = [];
    const r = await submitContact(
      form(),
      deps({
        rateLimit: (k) => {
          keys.push(k);
          return Promise.resolve(false);
        },
      }),
    );
    expect(r.status).toBe('busy');
    expect(keys).toEqual([`${A}:203.0.113.9`]);
    expect(await forSite(db, A).count(contactMessages)).toBe(0);
  });

  it.each([
    ['token Turnstile salah', form({ 'cf-turnstile-response': 'palsu' }), {}, 'captcha'],
    ['Turnstile belum dikonfigurasi', form(), { turnstileSecret: null }, 'unavailable'],
    ['isi tidak valid', form({ email: 'x' }), {}, 'invalid'],
  ] as const)('%s → %s, tidak disimpan', async (_label, f, over, status) => {
    const r = await submitContact(f, deps(over));
    expect(r.status).toBe(status);
    expect(await forSite(db, A).count(contactMessages)).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('tanpa notifier pesan tetap tersimpan', async () => {
    const r = await submitContact(form(), deps({ notifier: null }));
    expect(r.status).toBe('sent');
    expect(await forSite(db, A).count(contactMessages)).toBe(1);
  });

  it('email gagal tidak membatalkan pesan', async () => {
    const logs: string[] = [];
    const r = await submitContact(
      form(),
      deps({
        notifier: { from: 'a@b.co', to: 'c@d.co', send: () => Promise.reject(new Error('quota')) },
        log: (m) => logs.push(m),
      }),
    );
    await Promise.all(deferred);
    expect(r.status).toBe('sent');
    expect(await forSite(db, A).count(contactMessages)).toBe(1);
    expect(logs).toEqual(['contact: email notifikasi gagal']);
  });

  it('redirect tanpa form_id tidak punya anchor', () => {
    expect(contactRedirectPath({ status: 'busy', target: { returnTo: '/', formId: null } })).toBe(
      '/?contact=busy',
    );
  });
});
