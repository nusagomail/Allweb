/**
 * Blok inti Fase 1 (BLUEPRINT §7). Setiap blok = amplop `{ id, type, v, data }`;
 * `data` divalidasi schema Zod per tipe. Mengubah bentuk `data` secara tidak kompatibel
 * berarti menaikkan `v` dan menambah migrasi (ADR 0007).
 */
import { toolDataSchema } from '@allweb/module-tools';
import { z } from 'zod';

import {
  actionSchema,
  galleryImageSchema,
  hrefSchema,
  imageRefSchema,
  longText,
  shortText,
  videoRefSchema,
} from './common';
import { embedDataSchema } from './embed';
import { richTextSchema } from './rich-text';

const title = shortText(200).optional();

export const blockDataSchemas = {
  hero: z.strictObject({
    heading: shortText(200),
    subheading: longText(500).optional(),
    image: imageRefSchema.optional(),
    actions: z.array(actionSchema).max(2).default([]),
    align: z.enum(['start', 'center']).default('start'),
  }),
  rich_text: z.strictObject({ doc: richTextSchema }),
  image: z.strictObject({
    image: imageRefSchema,
    caption: shortText(300).optional(),
    width: z.enum(['content', 'wide', 'full']).default('content'),
  }),
  gallery: z.strictObject({
    title,
    images: z.array(galleryImageSchema).min(1).max(24),
    columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
    /** Kisi rapi (dipotong sama), susun (tinggi asli), atau geser samping. */
    layout: z.enum(['grid', 'masonry', 'carousel']).default('grid'),
    /** Klik gambar → tampilan besar (Popover API, tanpa JavaScript). */
    lightbox: z.boolean().default(true),
  }),
  features: z.strictObject({
    title,
    intro: longText(500).optional(),
    items: z
      .array(z.strictObject({ title: shortText(120), text: longText(500) }))
      .min(1)
      .max(12),
  }),
  cta: z.strictObject({
    heading: shortText(200),
    text: longText(500).optional(),
    action: actionSchema,
  }),
  testimonials: z.strictObject({
    title,
    items: z
      .array(
        z.strictObject({
          quote: longText(1000),
          name: shortText(100),
          role: shortText(120).optional(),
          photo: imageRefSchema.optional(),
        }),
      )
      .min(1)
      .max(12),
  }),
  faq: z.strictObject({
    title,
    items: z
      .array(z.strictObject({ question: shortText(300), answer: longText(3000) }))
      .min(1)
      .max(30),
  }),
  contact_form: z.strictObject({ title, intro: longText(500).optional() }),
  post_list: z.strictObject({
    title,
    limit: z.int().min(1).max(12).default(6),
    category: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(120)
      .optional(),
  }),
  stats: z.strictObject({
    title,
    items: z
      .array(z.strictObject({ value: shortText(20), label: shortText(100) }))
      .min(1)
      .max(8),
  }),
  logo_cloud: z.strictObject({
    title,
    logos: z
      .array(z.strictObject({ image: imageRefSchema, href: hrefSchema.optional() }))
      .min(1)
      .max(24),
  }),
  embed: embedDataSchema,
  video: z.strictObject({
    title,
    video: videoRefSchema,
    /** Gambar sampul sebelum diputar (juga dipakai `VideoObject` untuk Google). */
    poster: imageRefSchema.optional(),
    caption: longText(500).optional(),
    width: z.enum(['content', 'wide']).default('content'),
  }),
  /** Bagian teks (+ gambar & poin) yang muncul halus saat digulir (CSS saja, ADR 0025). */
  animated_section: z.strictObject({
    heading: shortText(200),
    text: longText(1500).optional(),
    image: imageRefSchema.optional(),
    imagePosition: z.enum(['start', 'end']).default('end'),
    items: z
      .array(z.strictObject({ title: shortText(120), text: longText(500).optional() }))
      .max(6)
      .default([]),
    effect: z.enum(['fade-up', 'fade', 'zoom', 'slide']).default('fade-up'),
  }),
  /** Alat interaktif terdaftar di `@allweb/module-tools` (ADR 0026), union per `tool`. */
  tool: toolDataSchema,
} as const;

export type BlockType = keyof typeof blockDataSchemas;
export const BLOCK_TYPES = Object.keys(blockDataSchemas) as BlockType[];

/** Versi skema terkini per tipe. */
export const BLOCK_VERSIONS: Record<BlockType, number> = {
  hero: 1,
  rich_text: 1,
  image: 1,
  gallery: 1,
  features: 1,
  cta: 1,
  testimonials: 1,
  faq: 1,
  contact_form: 1,
  post_list: 1,
  stats: 1,
  logo_cloud: 1,
  embed: 1,
  video: 1,
  animated_section: 1,
  tool: 1,
};

export type BlockDataOf<T extends BlockType> = z.output<(typeof blockDataSchemas)[T]>;
export type BlockInputOf<T extends BlockType> = z.input<(typeof blockDataSchemas)[T]>;

export type Block = {
  [T in BlockType]: { id: string; type: T; v: number; data: BlockDataOf<T> };
}[BlockType];
export type BlockOf<T extends BlockType> = Extract<Block, { type: T }>;
export type BlockInput = {
  [T in BlockType]: { id: string; type: T; v: number; data: BlockInputOf<T> };
}[BlockType];
