import { z } from 'zod';

import {
  BLOCK_TYPES,
  BLOCK_VERSIONS,
  blockDataSchemas,
  type Block,
  type BlockType,
} from './definitions';

const envelopeSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  type: z.string(),
  v: z.int().min(1),
  data: z.unknown(),
});

export interface BlockIssue {
  index: number;
  id?: string;
  type?: string;
  message: string;
}

const isBlockType = (type: string): type is BlockType =>
  (BLOCK_TYPES as readonly string[]).includes(type);

/** Validasi SATU blok (untuk admin: menolak simpan bila tidak valid). */
export function parseBlock(input: unknown): Block {
  const env = envelopeSchema.parse(input);
  if (!isBlockType(env.type)) throw new Error(`Tipe blok tidak dikenal: ${env.type}`);
  if (env.v !== BLOCK_VERSIONS[env.type]) {
    throw new Error(`Versi blok ${env.type} v${String(env.v)} tidak didukung`);
  }
  const data: unknown = blockDataSchemas[env.type].parse(env.data);
  return { id: env.id, type: env.type, v: env.v, data } as Block;
}

/**
 * Validasi daftar blok untuk ditampilkan. Blok yang rusak/tak dikenal DILEWATI (dicatat
 * di `issues`) agar satu blok bermasalah tidak membuat seluruh halaman gagal tampil.
 */
export function parseBlocks(input: unknown): { blocks: Block[]; issues: BlockIssue[] } {
  const blocks: Block[] = [];
  const issues: BlockIssue[] = [];
  if (!Array.isArray(input)) {
    return { blocks, issues: [{ index: -1, message: 'Daftar blok harus berupa array' }] };
  }
  const seen = new Set<string>();
  input.forEach((raw: unknown, index) => {
    try {
      const block = parseBlock(raw);
      if (seen.has(block.id)) throw new Error(`ID blok ganda: ${block.id}`);
      seen.add(block.id);
      blocks.push(block);
    } catch (err) {
      const env = envelopeSchema.partial().safeParse(raw);
      const message = err instanceof z.ZodError ? z.prettifyError(err) : String(err);
      issues.push({
        index,
        ...(env.success && env.data.id ? { id: env.data.id } : {}),
        ...(env.success && env.data.type ? { type: env.data.type } : {}),
        message,
      });
    }
  });
  return { blocks, issues };
}

/** Semua mediaId yang dirujuk blok (untuk dimuat sekali jalan sebelum render). */
export function collectMediaIds(blocks: readonly Block[]): string[] {
  const ids = new Set<string>();
  for (const block of blocks) {
    switch (block.type) {
      case 'hero':
        if (block.data.image) ids.add(block.data.image.mediaId);
        break;
      case 'image':
        ids.add(block.data.image.mediaId);
        break;
      case 'gallery':
        for (const img of block.data.images) ids.add(img.mediaId);
        break;
      case 'animated_section':
        if (block.data.image) ids.add(block.data.image.mediaId);
        break;
      case 'video':
        ids.add(block.data.video.mediaId);
        if (block.data.poster) ids.add(block.data.poster.mediaId);
        break;
      case 'testimonials':
        for (const item of block.data.items) if (item.photo) ids.add(item.photo.mediaId);
        break;
      case 'logo_cloud':
        for (const logo of block.data.logos) ids.add(logo.image.mediaId);
        break;
      default:
        break;
    }
  }
  return [...ids];
}
