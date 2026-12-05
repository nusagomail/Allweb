import type { BlockContext } from './context';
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

/**
 * Schema.org VideoObject untuk tiap blok `video` (GEO/SEO, ADR 0024). Google mewajibkan
 * `name`, `thumbnailUrl`, dan `uploadDate`: blok tanpa gambar sampul dilewati.
 */
export function videoJsonLd(
  blocks: readonly Block[],
  ctx: BlockContext,
  origin: string,
): Record<string, unknown>[] {
  const abs = (path: string) => new URL(path, origin).toString();
  return blocks.flatMap((b) => {
    if (b.type !== 'video' || !b.data.poster) return [];
    const video = ctx.media.get(b.data.video.mediaId);
    const poster = ctx.media.get(b.data.poster.mediaId);
    if (!video || !poster) return [];
    const name = b.data.title ?? video.alt;
    if (!name) return [];
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name,
        description: b.data.caption ?? (video.alt || name),
        thumbnailUrl: abs(poster.url),
        contentUrl: abs(video.url),
        ...(video.createdAt ? { uploadDate: video.createdAt.toISOString() } : {}),
        ...(video.width && video.height ? { width: video.width, height: video.height } : {}),
      },
    ];
  });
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
