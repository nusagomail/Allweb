import type { Block } from './definitions';

/** Schema.org FAQPage dari SEMUA blok `faq` di halaman (satu objek per halaman). */
export function faqJsonLd(blocks: readonly Block[]): Record<string, unknown> | undefined {
  const items = blocks.flatMap((b) => (b.type === 'faq' ? b.data.items : []));
  if (items.length === 0) return undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

/** JSON aman untuk disisipkan di <script type="application/ld+json">. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
