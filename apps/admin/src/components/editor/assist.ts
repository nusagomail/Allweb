/**
 * Pemanggil asisten AI dari editor (ADR 0029). Hasil hanya dimasukkan ke isian sebagai
 * saran; pemilik tetap meninjau lalu menekan "Simpan draf".
 */

export type AssistPayload =
  | { task: 'summarize' | 'seo'; locale: string; title: string; text: string }
  | { task: 'draft'; locale: string; title: string; notes: string };

export interface AssistResults {
  summarize: { task: 'summarize'; excerpt: string };
  seo: { task: 'seo'; seoTitle: string; seoDescription: string };
  draft: { task: 'draft'; paragraphs: string[] };
}

export type AssistReply<T> = { ok: true; result: T } | { ok: false; error: string };

export async function callAssist<K extends AssistPayload['task']>(
  url: string,
  payload: AssistPayload & { task: K },
): Promise<AssistReply<AssistResults[K]>> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => ({}))) as {
      result?: AssistResults[K];
      error?: string;
    };
    if (res.ok && body.result?.task === payload.task) return { ok: true, result: body.result };
    return { ok: false, error: body.error ?? `AI gagal (kode ${String(res.status)})` };
  } catch {
    return { ok: false, error: 'AI gagal: periksa koneksi internet lalu coba lagi.' };
  }
}

/** Teks polos dari dokumen Tiptap (paragraf dipisah baris baru). */
export function docToText(doc: unknown): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    const n = node as { type?: unknown; text?: unknown; content?: unknown };
    if (typeof n.text === 'string') out.push(n.text);
    if (Array.isArray(n.content)) n.content.forEach(walk);
    if (n.type !== 'text' && n.type !== 'doc') out.push('\n');
  };
  walk(doc);
  return out
    .join('')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Teks yang terbaca di blok halaman (string berisi kata; URL, id, dan pilihan diabaikan). */
export function blocksToText(blocks: readonly { data: unknown }[]): string {
  const out: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      const v = value.trim();
      if (v.includes(' ') && !/^(https?:|\/)/.test(v)) out.push(v);
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === 'object' && value !== null) Object.values(value).forEach(walk);
  };
  for (const b of blocks) walk(b.data);
  // Isi blok rich_text (dokumen Tiptap) ikut terkumpul: node `text` berisi kalimat.
  return out.join('\n');
}

export const AI_FILLED = 'Saran AI dimasukkan. Periksa dan ubah bila perlu, lalu Simpan draf.';
