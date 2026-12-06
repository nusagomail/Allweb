/**
 * JSON-LD (BLUEPRINT §9): WebSite, Organization/LocalBusiness, BreadcrumbList, Article, Product.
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

export type OfferAvailability = 'InStock' | 'OutOfStock';

export interface ProductOffer {
  /** Satuan terkecil mata uang (IDR = rupiah). */
  price: number;
  sku?: string | null | undefined;
  availability: OfferAvailability;
}

/**
 * Produk toko (ADR 0034). Satu varian → `Offer`; beberapa varian → `AggregateOffer`
 * (harga terendah–tertinggi). Harga ditulis sebagai string desimal tanpa pemisah ribuan.
 */
export function productJsonLd(input: {
  name: string;
  description: string;
  url: string;
  images: readonly string[];
  currency: string;
  /** Hanya varian yang aktif; kosong → tanpa `offers`. */
  offers: readonly ProductOffer[];
  siteUrl: string;
  siteName: string;
  inLanguage: string;
}): JsonLd {
  const amount = (n: number) => String(n);
  const seller = {
    '@type': 'Organization',
    '@id': `${input.siteUrl}#organization`,
    name: input.siteName,
  };
  const anyInStock = input.offers.some((o) => o.availability === 'InStock');
  const schemaAvailability = (a: OfferAvailability) => `https://schema.org/${a}`;
  const [single] = input.offers;
  let offers: JsonLd | undefined;
  if (input.offers.length === 1 && single) {
    offers = {
      '@type': 'Offer',
      url: input.url,
      price: amount(single.price),
      priceCurrency: input.currency,
      availability: schemaAvailability(single.availability),
      itemCondition: 'https://schema.org/NewCondition',
      seller,
    };
  } else if (input.offers.length > 1) {
    const prices = input.offers.map((o) => o.price);
    offers = {
      '@type': 'AggregateOffer',
      url: input.url,
      lowPrice: amount(Math.min(...prices)),
      highPrice: amount(Math.max(...prices)),
      offerCount: input.offers.length,
      priceCurrency: input.currency,
      availability: schemaAvailability(anyInStock ? 'InStock' : 'OutOfStock'),
      seller,
    };
  }
  const sku = input.offers.length === 1 ? single?.sku : undefined;
  return {
    '@context': CONTEXT,
    '@type': 'Product',
    '@id': `${input.url}#product`,
    name: input.name,
    description: input.description,
    url: input.url,
    ...(input.images.length ? { image: input.images } : {}),
    ...(sku ? { sku } : {}),
    brand: { '@type': 'Brand', name: input.siteName },
    ...(offers ? { offers } : {}),
    inLanguage: input.inLanguage,
  };
}
