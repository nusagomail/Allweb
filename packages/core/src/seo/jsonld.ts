/**
 * JSON-LD (BLUEPRINT §9): WebSite, Organization/LocalBusiness, BreadcrumbList, Article.
 * FAQPage dibuat dari blok (`@allweb/blocks`). Serialisasi aman: `serializeJsonLd`.
 */
import type { SeoSettings } from './settings';

type JsonLd = Record<string, unknown>;
const CONTEXT = 'https://schema.org';

export function websiteJsonLd(input: { name: string; url: string; inLanguage: string }): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'WebSite',
    '@id': `${input.url}#website`,
    name: input.name,
    url: input.url,
    inLanguage: input.inLanguage,
  };
}

export function organizationJsonLd(input: {
  name: string;
  /** URL beranda (origin + '/'). */
  url: string;
  organization?: SeoSettings['organization'];
  logoUrl?: string | undefined;
}): JsonLd {
  const org = input.organization ?? {};
  return {
    '@context': CONTEXT,
    '@type': org.type ?? 'Organization',
    '@id': `${input.url}#organization`,
    name: input.name,
    url: input.url,
    ...(org.legalName ? { legalName: org.legalName } : {}),
    ...(input.logoUrl ? { logo: input.logoUrl } : {}),
    ...(org.telephone ? { telephone: org.telephone } : {}),
    ...(org.email ? { email: org.email } : {}),
    ...(org.address ? { address: org.address } : {}),
    ...(org.sameAs?.length ? { sameAs: org.sameAs } : {}),
  };
}

export function breadcrumbJsonLd(items: readonly { name: string; url: string }[]): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export interface ArticleAuthor {
  name: string;
  description?: string | null | undefined;
  image?: string | undefined;
  /** Profil penulis di tempat lain (situs pribadi, LinkedIn, dll.). */
  sameAs?: readonly string[] | undefined;
}

function personJsonLd(a: ArticleAuthor): JsonLd {
  return {
    '@type': 'Person',
    name: a.name,
    ...(a.description ? { description: a.description } : {}),
    ...(a.image ? { image: a.image } : {}),
    ...(a.sameAs?.length ? { url: a.sameAs[0], sameAs: a.sameAs } : {}),
  };
}

export function articleJsonLd(input: {
  headline: string;
  description: string;
  url: string;
  image?: string | undefined;
  datePublished: Date;
  dateModified?: Date | undefined;
  /** Penulis (E-E-A-T). Tanpa penulis → organisasi situs sebagai penulis. */
  author?: ArticleAuthor | undefined;
  /** URL beranda situs; publisher merujuk ke Organization situs. */
  siteUrl: string;
  siteName: string;
  inLanguage: string;
  keywords?: readonly string[] | undefined;
}): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'BlogPosting',
    mainEntityOfPage: { '@type': 'WebPage', '@id': input.url },
    headline: input.headline.slice(0, 110),
    description: input.description,
    url: input.url,
    ...(input.image ? { image: [input.image] } : {}),
    datePublished: input.datePublished.toISOString(),
    dateModified: (input.dateModified ?? input.datePublished).toISOString(),
    author: input.author
      ? personJsonLd(input.author)
      : { '@type': 'Organization', name: input.siteName, url: input.siteUrl },
    publisher: {
      '@type': 'Organization',
      '@id': `${input.siteUrl}#organization`,
      name: input.siteName,
    },
    inLanguage: input.inLanguage,
    ...(input.keywords?.length ? { keywords: input.keywords.join(', ') } : {}),
  };
}
