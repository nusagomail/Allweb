import { describe, expect, it } from 'vitest';

import { parseSettingsSection, THEME_CATALOG, type FormLike } from '../src';

const form = (entries: [string, string][]): FormLike => {
  const data = new FormData();
  for (const [k, v] of entries) data.append(k, v);
  return data;
};
const SITE = {
  defaultLocale: 'id',
  enabledLocales: ['id', 'en'],
  settings: {
    contact: { notifyEmail: 'a@example.com' },
    seo: { organization: { logoMediaId: '00000000-0000-4000-8000-000000000006' } },
  },
  modules: { blog: true, eksperimen: true },
};

describe('pengaturan situs', () => {
  it('umum: nama wajib, status dikenal', () => {
    expect(
      parseSettingsSection(
        'general',
        form([
          ['name', ' Kopi '],
          ['status', 'active'],
        ]),
        SITE,
      ),
    ).toEqual({ ok: true, value: { name: 'Kopi', status: 'active' } });
    expect(
      parseSettingsSection(
        'general',
        form([
          ['name', ''],
          ['status', 'active'],
        ]),
        SITE,
      ).ok,
    ).toBe(false);
    expect(
      parseSettingsSection(
        'general',
        form([
          ['name', 'X'],
          ['status', 'hapus'],
        ]),
        SITE,
      ).ok,
    ).toBe(false);
  });

  it('tema hanya dari katalog', () => {
    expect(THEME_CATALOG.map((t) => t.slug)).toContain('_base');
    expect(parseSettingsSection('appearance', form([['themeSlug', '_base']]), SITE).ok).toBe(true);
    expect(parseSettingsSection('appearance', form([['themeSlug', 'tidak-ada']]), SITE).ok).toBe(
      false,
    );
  });

  it('bahasa: utama harus aktif, minimal satu, nilai asing ditolak', () => {
    expect(
      parseSettingsSection(
        'languages',
        form([
          ['enabledLocales', 'en'],
          ['enabledLocales', 'id'],
          ['defaultLocale', 'en'],
        ]),
        SITE,
      ),
    ).toEqual({ ok: true, value: { enabledLocales: ['id', 'en'], defaultLocale: 'en' } });
    const bad = [
      form([
        ['enabledLocales', 'en'],
        ['defaultLocale', 'id'],
      ]),
      form([['defaultLocale', 'id']]),
      form([
        ['enabledLocales', 'id'],
        ['enabledLocales', 'fr'],
        ['defaultLocale', 'id'],
      ]),
    ];
    for (const f of bad) expect(parseSettingsSection('languages', f, SITE).ok).toBe(false);
  });

  it('modul: centang = aktif; modul lain dipertahankan', () => {
    expect(parseSettingsSection('modules', form([]), SITE)).toEqual({
      ok: true,
      value: {
        modules: {
          blog: false,
          tools: false,
          ai: false,
          livechat: false,
          shop: false,
          eksperimen: true,
        },
      },
    });
    expect(parseSettingsSection('modules', form([['module_blog', 'on']]), SITE)).toEqual({
      ok: true,
      value: {
        modules: {
          blog: true,
          tools: false,
          ai: false,
          livechat: false,
          shop: false,
          eksperimen: true,
        },
      },
    });
  });

  it('SEO: digabung ke settings, isian kosong dibuang, logo lama dipertahankan', () => {
    const result = parseSettingsSection(
      'seo',
      form([
        ['description_id', 'Kopi enak dari Nusa.'],
        ['description_en', ''],
        ['aiBots', 'block'],
        ['orgType', 'LocalBusiness'],
        ['legalName', 'PT Kopi Nusa'],
        ['telephone', ''],
        ['email', 'halo@example.com'],
        ['sameAs', 'https://instagram.com/kopi\nhttps://facebook.com/kopi'],
      ]),
      SITE,
    );
    expect(result).toEqual({
      ok: true,
      value: {
        settings: {
          contact: { notifyEmail: 'a@example.com' },
          seo: {
            description: { id: 'Kopi enak dari Nusa.' },
            aiBots: 'block',
            organization: {
              type: 'LocalBusiness',
              legalName: 'PT Kopi Nusa',
              email: 'halo@example.com',
              sameAs: ['https://instagram.com/kopi', 'https://facebook.com/kopi'],
              logoMediaId: '00000000-0000-4000-8000-000000000006',
            },
          },
        },
      },
    });
    const bad = [
      [['email', 'bukan-email']],
      [['sameAs', 'http://tidak-aman.example']],
      [['sameAs', 'javascript:alert(1)']],
      [['orgType', 'Person']],
      [['description_id', 'x'.repeat(301)]],
    ] as [string, string][][];
    for (const entries of bad) {
      expect(parseSettingsSection('seo', form(entries), SITE).ok, JSON.stringify(entries)).toBe(
        false,
      );
    }
  });
});
