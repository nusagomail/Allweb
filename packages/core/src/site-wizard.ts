/**
 * Wizard situs baru (BLUEPRINT §12, ADR 0018): nama, alamat admin (slug), tema, bahasa,
 * modul, dan domain opsional. Semua dicek dulu, baru disimpan: situs (status draf),
 * domain, dan halaman beranda kosong (draf) supaya situs langsung bisa diisi.
 */
import {
  createSite,
  forSite,
  getSiteBySlug,
  LOCALES,
  siteSlugSchema,
  type Db,
  type Locale,
  type Site,
  updateSite,
} from '@allweb/db';
import { z } from 'zod';

import { createPage } from './content/page-editor';
import { HOME_SLUG } from './content/pages';
import { zodIssues, type FieldIssue, type ValidationResult } from './content/editing';
import { addDomain, validateNewDomain } from './domains';
import { THEME_CATALOG, type FormLike } from './site-settings';

/** Alamat admin dari nama situs: "Kopi Nusa & Co." → "kopi-nusa-co". */
export function slugFromName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '');
}

/** Alamat admin yang bentrok dengan halaman admin (`/sites/new`). */
export const RESERVED_SITE_SLUGS: readonly string[] = ['new'];

const themeSlugs = THEME_CATALOG.map((t) => t.slug) as [string, ...string[]];

const wizardSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama situs wajib diisi').max(120),
    slug: siteSlugSchema,
    themeSlug: z.enum(themeSlugs, 'Pilih tema'),
    enabledLocales: z.array(z.enum(LOCALES)).min(1, 'Pilih minimal satu bahasa'),
    defaultLocale: z.enum(LOCALES, 'Pilih bahasa utama'),
    blog: z.boolean(),
    tools: z.boolean().default(false),
    ai: z.boolean().default(false),
    domain: z.string().max(300),
  })
  .refine((v) => v.enabledLocales.includes(v.defaultLocale), {
    error: 'Bahasa utama harus termasuk bahasa yang aktif',
    path: ['defaultLocale'],
  });
export type NewSiteInput = z.infer<typeof wizardSchema>;

const HOME_TITLE: Record<Locale, string> = { id: 'Beranda', en: 'Home' };

/** Isian form wizard → input. Alamat admin kosong → dibuat dari nama. */
export function readNewSiteForm(form: FormLike): Record<string, unknown> {
  const text = (k: string) => {
    const v = form.get(k);
    return typeof v === 'string' ? v.trim() : '';
  };
  const name = text('name');
  const slug = text('slug') || slugFromName(name);
  const chosen = form.getAll('enabledLocales').filter((v) => typeof v === 'string');
  return {
    name,
    slug,
    themeSlug: text('themeSlug') || '_base',
    enabledLocales: [
      ...LOCALES.filter((l) => chosen.includes(l)),
      ...chosen.filter((v) => !(LOCALES as readonly string[]).includes(v)),
    ],
    defaultLocale: text('defaultLocale'),
    blog: form.get('blog') === 'on',
    tools: form.get('tools') === 'on',
    ai: form.get('ai') === 'on',
    domain: text('domain'),
  };
}

/** Buat situs baru dari wizard. Gagal validasi → tidak ada yang disimpan. */
export async function createSiteFromWizard(
  db: Db,
  input: unknown,
  actor: string,
): Promise<ValidationResult<{ site: Site; domain: string | null }>> {
  const parsed = wizardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
  const data = parsed.data;
  const issues: FieldIssue[] = [];
  if (RESERVED_SITE_SLUGS.includes(data.slug)) {
    issues.push({ path: 'slug', message: 'Alamat admin ini tidak boleh dipakai' });
  } else if (await getSiteBySlug(db, data.slug)) {
    issues.push({ path: 'slug', message: 'Alamat admin ini sudah dipakai situs lain' });
  }
  let domain: string | null = null;
  if (data.domain !== '') {
    const valid = await validateNewDomain(db, data.domain);
    if (valid.ok) domain = valid.value;
    else issues.push(...valid.issues.map((i) => ({ ...i, path: 'domain' })));
  }
  if (issues.length > 0) return { ok: false, issues };

  const site = await createSite(db, {
    slug: data.slug,
    name: data.name,
    themeSlug: data.themeSlug,
    defaultLocale: data.defaultLocale,
    enabledLocales: data.enabledLocales,
    status: 'draft',
  });
  const scope = forSite(db, site.id);
  const updated =
    (await updateSite(db, site.id, {
      modules: { blog: data.blog, tools: data.tools, ai: data.ai },
    })) ?? site;
  if (domain) {
    const added = await addDomain(db, scope, domain);
    if (!added.ok) domain = null;
  }
  await createPage(
    scope,
    { slug: HOME_SLUG, title: HOME_TITLE[data.defaultLocale], locale: data.defaultLocale },
    actor,
  );
  return { ok: true, value: { site: updated, domain } };
}
