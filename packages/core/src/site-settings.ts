/**
 * Pengaturan situs dari admin (BLUEPRINT §12, ADR 0017): umum, tampilan (tema), bahasa,
 * modul, dan SEO default. Setiap bagian disimpan lewat form sendiri; hasilnya patch untuk
 * `updateSite` (@allweb/db). Isian form selalu divalidasi Zod di sini.
 */
import { LOCALES, SITE_STATUSES, type Locale, type UpdateSiteInput } from '@allweb/db';
import { z } from 'zod';

import { zodIssues, type FieldIssue, type ValidationResult } from './content/editing';
import { AI_BOT_POLICIES, seoSettingsSchema, type SeoSettings } from './seo/settings';

/**
 * Tema yang bisa dipilih di admin. HARUS sama dengan registry `apps/web/src/themes/registry.ts`
 * (dicek tes apps/web). Admin tidak memuat kode tema, hanya katalog ini.
 */
export const THEME_CATALOG = [
  {
    slug: '_base',
    name: 'Dasar',
    description: 'Tema acuan yang bersih dan netral; fallback untuk semua tema.',
  },
  {
    slug: 'samudra',
    name: 'Samudra',
    description:
      'Pita laut dalam dengan tepi ombak dan judul serif besar; cocok untuk usaha pesisir.',
  },
  {
    slug: 'kode',
    name: 'Kode',
    description:
      'Jendela editor kode dan tipografi teknis berwarna kobalt; cocok untuk jasa pembuatan website.',
  },
  {
    slug: 'torsi',
    name: 'Torsi',
    description:
      'Pita aspal dengan garis kecepatan oranye dan judul miring tebal; cocok untuk usaha otomotif.',
  },
  {
    slug: 'baja',
    name: 'Baja',
    description:
      'Gambar teknik di kertas milimeter, pelat baja berpaku keling, aksen hijau patina; cocok untuk usaha teknik & fabrikasi.',
  },
] as const satisfies readonly { slug: string; name: string; description: string }[];

/** Modul yang bisa dinyalakan per situs (`sites.modules`). */
export const SITE_MODULES = [
  { key: 'blog', name: 'Blog', description: 'Artikel, kategori, tag, dan RSS.' },
  {
    key: 'tools',
    name: 'Alat interaktif',
    description: 'Kalkulator dan alat lain yang dipasang lewat blok "Alat interaktif".',
  },
  {
    key: 'ai',
    name: 'AI',
    description: 'Fitur AI (asisten, terjemahan, chatbot) dengan batas pemakaian harian.',
  },
  {
    key: 'livechat',
    name: 'Live chat',
    description: 'Pengunjung bisa chat langsung dengan Anda; dibalas dari menu "Live chat".',
  },
  {
    key: 'shop',
    name: 'Toko',
    description: 'Katalog produk dengan harga, pilihan (varian), dan stok di alamat /shop.',
  },
] as const;

export const SETTINGS_SECTIONS = ['general', 'appearance', 'languages', 'modules', 'seo'] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** Data form yang dibaca (cukup `get` / `getAll` seperti FormData). */
export interface FormLike {
  get(name: string): unknown;
  getAll(name: string): unknown[];
}

/** Kolom situs yang dibutuhkan untuk menggabungkan pengaturan. */
export interface SettingsSite {
  defaultLocale: string;
  enabledLocales: readonly string[];
  settings: Record<string, unknown>;
  modules: Record<string, unknown>;
}

const text = (form: FormLike, name: string): string => {
  const v = form.get(name);
  return typeof v === 'string' ? v.trim() : '';
};
const optional = (value: string): string | undefined => (value === '' ? undefined : value);

const generalSchema = z.object({
  name: z.string().trim().min(1, 'Nama situs wajib diisi').max(120),
  status: z.enum(SITE_STATUSES, 'Status tidak dikenal'),
});

const themeSlugs = THEME_CATALOG.map((t) => t.slug) as [string, ...string[]];
const appearanceSchema = z.object({ themeSlug: z.enum(themeSlugs, 'Tema tidak tersedia') });

const languagesSchema = z
  .object({
    enabledLocales: z.array(z.enum(LOCALES)).min(1, 'Pilih minimal satu bahasa'),
    defaultLocale: z.enum(LOCALES, 'Bahasa utama tidak dikenal'),
  })
  .refine((v) => v.enabledLocales.includes(v.defaultLocale), {
    error: 'Bahasa utama harus termasuk bahasa yang aktif',
    path: ['defaultLocale'],
  });

function parseSeo(form: FormLike, site: SettingsSite): ValidationResult<SeoSettings> {
  const current = (site.settings['seo'] ?? {}) as { organization?: { logoMediaId?: unknown } };
  const description: Partial<Record<Locale, string>> = {};
  for (const locale of LOCALES) {
    const v = text(form, `description_${locale}`);
    if (v) description[locale] = v;
  }
  const sameAs = text(form, 'sameAs')
    .split(/\s+/)
    .filter((s) => s !== '');
  const organization = {
    type: optional(text(form, 'orgType')),
    legalName: optional(text(form, 'legalName')),
    telephone: optional(text(form, 'telephone')),
    email: optional(text(form, 'email')),
    address: optional(text(form, 'address')),
    sameAs: sameAs.length > 0 ? sameAs : undefined,
    // Logo dipilih lewat pustaka media (menyusul); nilai lama dipertahankan.
    logoMediaId:
      typeof current.organization?.logoMediaId === 'string'
        ? current.organization.logoMediaId
        : undefined,
  };
  const aiBots = text(form, 'aiBots');
  const parsed = seoSettingsSchema.safeParse({
    description: Object.keys(description).length > 0 ? description : undefined,
    aiBots: (AI_BOT_POLICIES as readonly string[]).includes(aiBots) ? aiBots : undefined,
    organization: Object.values(organization).some((v) => v !== undefined)
      ? organization
      : undefined,
  });
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  return { ok: true, value: JSON.parse(JSON.stringify(parsed.data)) as SeoSettings };
}

/** Form satu bagian → patch untuk `updateSite`. */
export function parseSettingsSection(
  section: SettingsSection,
  form: FormLike,
  site: SettingsSite,
): ValidationResult<UpdateSiteInput> {
  const fail = (issues: FieldIssue[]) => ({ ok: false as const, issues });
  switch (section) {
    case 'general': {
      const r = generalSchema.safeParse({ name: text(form, 'name'), status: text(form, 'status') });
      return r.success ? { ok: true, value: r.data } : fail(zodIssues(r.error));
    }
    case 'appearance': {
      const r = appearanceSchema.safeParse({ themeSlug: text(form, 'themeSlug') });
      return r.success ? { ok: true, value: r.data } : fail(zodIssues(r.error));
    }
    case 'languages': {
      const chosen = form.getAll('enabledLocales').filter((v) => typeof v === 'string');
      // Urutan mengikuti LOCALES supaya stabil; nilai asing ditolak skema.
      const enabled = [
        ...LOCALES.filter((l) => chosen.includes(l)),
        ...chosen.filter((v) => !(LOCALES as readonly string[]).includes(v)),
      ];
      const r = languagesSchema.safeParse({
        enabledLocales: enabled,
        defaultLocale: text(form, 'defaultLocale'),
      });
      return r.success ? { ok: true, value: r.data } : fail(zodIssues(r.error));
    }
    case 'modules': {
      const modules: Record<string, boolean> = {};
      for (const [key, value] of Object.entries(site.modules)) {
        if (typeof value === 'boolean') modules[key] = value;
      }
      for (const m of SITE_MODULES) modules[m.key] = form.get(`module_${m.key}`) === 'on';
      return { ok: true, value: { modules } };
    }
    case 'seo': {
      const r = parseSeo(form, site);
      if (!r.ok) return r;
      return { ok: true, value: { settings: { ...site.settings, seo: r.value } } };
    }
  }
}
