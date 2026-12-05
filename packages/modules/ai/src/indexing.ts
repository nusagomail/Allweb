/**
 * Index konten untuk chatbot (ADR 0031): teks halaman & artikel yang tampil publik dipotong
 * per bagian, diubah jadi vektor (embedding), lalu disimpan di Vectorize dengan
 * `namespace = siteId` supaya pencarian satu situs tidak pernah melihat konten situs lain.
 * Diperbarui lewat Queue setiap kali konten terbit. Fungsi di sini tidak bergantung pada
 * tipe runtime Cloudflare (binding diberi bentuk minimal) supaya mudah dites.
 */
import { mapBlockText, type BlockType } from '@allweb/blocks';
import { z } from 'zod';

/** Model embedding multibahasa (Indonesia & Inggris), vektor 1024 dimensi. */
export const EMBEDDING_MODEL = '@cf/baai/bge-m3';
export const EMBEDDING_DIMENSIONS = 1024;
/** Panjang target satu potongan teks (karakter). */
export const CHUNK_CHARS = 1000;
/** Batas potongan per konten per bahasa (± 24.000 karakter): membatasi biaya & ukuran index. */
export const MAX_CHUNKS = 24;
/** Penundaan maksimum pesan Queue (12 jam); jadwal lebih jauh dikirim ulang bertahap. */
export const MAX_QUEUE_DELAY_SECONDS = 43_200;

export const INDEX_KINDS = ['page', 'post'] as const;
export type IndexKind = (typeof INDEX_KINDS)[number];

/** Isi pesan Queue: "perbarui index konten ini". Divalidasi ulang di konsumen. */
export const indexJobSchema = z.object({
  siteId: z.uuid(),
  kind: z.enum(INDEX_KINDS),
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
});
export type IndexJob = z.infer<typeof indexJobSchema>;

/** Isi satu konten dalam satu bahasa yang siap di-index. */
export interface IndexDoc {
  title: string;
  /** Path publik lengkap dengan prefix bahasa (mis. `/en/blog/halo`). */
  path: string;
  text: string;
}

/** Metadata yang disimpan bersama vektor (dibaca chatbot untuk menjawab & menautkan sumber). */
export interface IndexMetadata {
  [key: string]: string | number;
  siteId: string;
  kind: IndexKind;
  id: string;
  locale: string;
  path: string;
  title: string;
  text: string;
  part: number;
}

export interface IndexVector {
  id: string;
  values: number[];
  namespace: string;
  metadata: IndexMetadata;
}

/** Bentuk minimal binding Vectorize yang dipakai. */
export interface VectorStore {
  upsert(vectors: IndexVector[]): Promise<unknown>;
  deleteByIds(ids: string[]): Promise<unknown>;
}

export interface Embedder {
  readonly name: 'workers-ai' | 'fake';
  embed(
    texts: string[],
    meta: { siteId: string; feature?: 'index' | 'chatbot' },
  ): Promise<number[][]>;
}

/** Bentuk minimal binding Workers AI untuk embedding. */
export interface EmbeddingBinding {
  run(
    model: string,
    inputs: { text: string[] },
    options: { gateway: { id: string; metadata: Record<string, string> } },
  ): Promise<unknown>;
}

const embeddingOutputSchema = z.object({ data: z.array(z.array(z.number())) });

export function workersAiEmbedder(binding: EmbeddingBinding, gatewayId: string): Embedder {
  return {
    name: 'workers-ai',
    async embed(texts, meta) {
      const output = await binding.run(
        EMBEDDING_MODEL,
        { text: texts },
        {
          gateway: {
            id: gatewayId,
            metadata: { siteId: meta.siteId, feature: meta.feature ?? 'index' },
          },
        },
      );
      const { data } = embeddingOutputSchema.parse(output);
      if (data.length !== texts.length) throw new Error('Jumlah vektor tidak sesuai');
      return data;
    },
  };
}

/** Embedding palsu yang deterministik untuk tes (tanpa jaringan & biaya). */
export function fakeEmbedder(dimensions = 8): Embedder {
  return {
    name: 'fake',
    embed(texts) {
      return Promise.resolve(
        texts.map((t) => {
          const v = Array.from({ length: dimensions }, () => 0);
          for (let i = 0; i < t.length; i++) v[i % dimensions] = (v[i % dimensions] ?? 0) + 1;
          return v;
        }),
      );
    },
  };
}

/** ID vektor stabil: memperbarui konten menimpa potongan yang sama (≤ 64 byte). */
export const vectorId = (kind: IndexKind, id: string, locale: string, part: number): string =>
  `${kind === 'page' ? 'p' : 'a'}:${id}:${locale}:${String(part)}`;

const clean = (s: string): string =>
  s
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Potong teks menjadi bagian ± `size` karakter di batas kalimat. Kalimat yang terlalu
 * panjang dipotong paksa. Hasil maksimal `MAX_CHUNKS` bagian.
 */
export function chunkText(text: string, size = CHUNK_CHARS): string[] {
  const sentences = clean(text)
    .split(/(?<=[.!?…])\s+/u)
    .flatMap((s) => {
      const parts: string[] = [];
      for (let i = 0; i < s.length; i += size) parts.push(s.slice(i, i + size));
      return parts;
    })
    .filter((s) => s !== '');
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    if (current !== '' && current.length + 1 + s.length > size) {
      chunks.push(current);
      if (chunks.length === MAX_CHUNKS) return chunks;
      current = s;
    } else {
      current = current === '' ? s : `${current} ${s}`;
    }
  }
  if (current !== '') chunks.push(current);
  return chunks.slice(0, MAX_CHUNKS);
}

/** Teks yang terbaca di blok halaman (lewat peta isian teks blok, ADR 0030). */
export function blocksText(blocks: readonly { type: BlockType; data: unknown }[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    if (typeof b.data !== 'object' || b.data === null) continue;
    mapBlockText(b.type, b.data as Record<string, unknown>, (t) => {
      out.push(t);
      return t;
    });
  }
  return out.join('\n');
}

/** Teks polos dari dokumen Tiptap (setiap paragraf/judul/butir jadi satu baris). */
export function docText(doc: unknown): string {
  const lines: string[] = [];
  let line = '';
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    const n = node as { type?: unknown; text?: unknown; content?: unknown };
    if (n.type === 'text' && typeof n.text === 'string') line += n.text;
    if (Array.isArray(n.content)) n.content.forEach(walk);
    if (n.type !== 'text' && line.trim() !== '') {
      lines.push(line.trim());
      line = '';
    }
  };
  walk(doc);
  if (line.trim() !== '') lines.push(line.trim());
  return lines.join('\n');
}

export interface IndexOutcome {
  /** Jumlah potongan yang disimpan per bahasa (0 = konten tidak tampil di bahasa itu). */
  chunks: Record<string, number>;
}

/**
 * Perbarui index satu konten di semua bahasa situs: konten yang tampil di-embed lalu
 * di-upsert; potongan lama yang tidak terpakai (atau konten yang tidak tampil lagi) dihapus.
 */
export async function indexContent(options: {
  job: IndexJob;
  locales: readonly string[];
  load: (locale: string) => Promise<IndexDoc | null>;
  embedder: Embedder;
  store: VectorStore;
}): Promise<IndexOutcome> {
  const { job, embedder, store } = options;
  const chunks: Record<string, number> = {};
  const stale: string[] = [];
  for (const locale of options.locales) {
    const doc = await options.load(locale);
    const parts = doc ? chunkText(doc.text) : [];
    if (doc && parts.length > 0) {
      const title = clean(doc.title).slice(0, 200);
      // Judul ikut di-embed supaya pertanyaan yang menyebut judul tetap cocok.
      const values = await embedder.embed(
        parts.map((p) => `${title}\n${p}`),
        { siteId: job.siteId },
      );
      await store.upsert(
        parts.map((text, part) => ({
          id: vectorId(job.kind, job.id, locale, part),
          values: values[part] ?? [],
          namespace: job.siteId,
          metadata: {
            siteId: job.siteId,
            kind: job.kind,
            id: job.id,
            locale,
            path: doc.path,
            title,
            text,
            part,
          },
        })),
      );
    }
    chunks[locale] = parts.length;
    for (let part = parts.length; part < MAX_CHUNKS; part++) {
      stale.push(vectorId(job.kind, job.id, locale, part));
    }
  }
  if (stale.length > 0) await store.deleteByIds(stale);
  return { chunks };
}

/** Penundaan pesan Queue untuk konten terjadwal (detik, dibatasi 12 jam). */
export function queueDelaySeconds(at: Date, now: Date): number {
  const seconds = Math.ceil((at.getTime() - now.getTime()) / 1000) + 5;
  return Math.min(Math.max(seconds, 0), MAX_QUEUE_DELAY_SECONDS);
}
