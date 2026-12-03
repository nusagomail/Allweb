/**
 * Blok `embed` hanya untuk penyedia yang diizinkan. Yang disimpan hanya ID/kueri,
 * URL iframe dibangun di sini, jadi konten tidak bisa menyematkan situs sembarang.
 */
import { z } from 'zod';

import { shortText } from './common';

const common = {
  title: shortText(200),
  aspect: z.enum(['16:9', '4:3', '1:1']).default('16:9'),
};

export const embedDataSchema = z.discriminatedUnion('provider', [
  z.strictObject({
    provider: z.literal('youtube'),
    videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/, 'ID video YouTube tidak valid'),
    ...common,
  }),
  z.strictObject({
    provider: z.literal('vimeo'),
    videoId: z.string().regex(/^\d{1,12}$/, 'ID video Vimeo tidak valid'),
    ...common,
  }),
  z.strictObject({
    provider: z.literal('google_maps'),
    query: shortText(300),
    ...common,
  }),
]);
export type EmbedData = z.output<typeof embedDataSchema>;

/** Origin yang perlu diizinkan di CSP `frame-src` (tugas keamanan publik). */
export const EMBED_ORIGINS = [
  'https://www.youtube-nocookie.com',
  'https://player.vimeo.com',
  'https://www.google.com',
] as const;

export function embedSrc(data: EmbedData): string {
  switch (data.provider) {
    case 'youtube':
      return `https://www.youtube-nocookie.com/embed/${data.videoId}`;
    case 'vimeo':
      return `https://player.vimeo.com/video/${data.videoId}?dnt=1`;
    case 'google_maps':
      return `https://www.google.com/maps?output=embed&q=${encodeURIComponent(data.query)}`;
  }
}
