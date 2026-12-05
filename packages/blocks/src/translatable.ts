/**
 * Teks yang bisa diterjemahkan di dalam blok (ADR 0030): isian `text`, `textarea`, `richtext`
 * (node teks Tiptap), keterangan `imageList`, termasuk di dalam `group`, `list`, dan varian.
 * Tautan, pilihan, angka, dan media tidak disentuh. Dipakai editor admin untuk terjemahan AI:
 * kumpulkan teks → terjemahkan → pasang kembali di posisi yang sama.
 */
import type { BlockType } from './definitions';
import { BLOCK_FORMS, type FieldSpec } from './fields';

/** Pengubah satu teks (mis. kumpulkan, atau ganti dengan terjemahan berurutan). */
export type TextMapper = (text: string) => string;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Ganti setiap node `text` di dokumen Tiptap. Struktur & tanda format dipertahankan. */
export function mapDocText(doc: unknown, fn: TextMapper): unknown {
  if (Array.isArray(doc)) return doc.map((n) => mapDocText(n, fn));
  if (!isObj(doc)) return doc;
  const out: Obj = { ...doc };
  if (doc['type'] === 'text' && typeof doc['text'] === 'string' && doc['text'].trim() !== '') {
    out['text'] = fn(doc['text']);
  }
  if (Array.isArray(doc['content'])) out['content'] = mapDocText(doc['content'], fn);
  return out;
}

function mapFields(fields: readonly FieldSpec[], data: Obj, fn: TextMapper): Obj {
  const out: Obj = { ...data };
  for (const f of fields) {
    const value = data[f.key];
    switch (f.kind) {
      case 'text':
      case 'textarea':
        if (typeof value === 'string' && value.trim() !== '') out[f.key] = fn(value);
        break;
      case 'richtext':
        out[f.key] = mapDocText(value, fn);
        break;
      case 'group':
        if (isObj(value)) out[f.key] = mapFields(f.fields, value, fn);
        break;
      case 'list':
        if (Array.isArray(value)) {
          out[f.key] = value.map((item: unknown) =>
            isObj(item) ? mapFields(f.fields, item, fn) : item,
          );
        }
        break;
      case 'imageList':
        if (f.captions && Array.isArray(value)) {
          out[f.key] = value.map((item: unknown) =>
            isObj(item) && typeof item['caption'] === 'string' && item['caption'].trim() !== ''
              ? { ...item, caption: fn(item['caption']) }
              : item,
          );
        }
        break;
      default:
        break;
    }
  }
  return out;
}

/** Ganti semua teks yang bisa diterjemahkan di data satu blok. */
export function mapBlockText(type: BlockType, data: Obj, fn: TextMapper): Obj {
  const form = BLOCK_FORMS[type];
  let out = mapFields(form.fields, data, fn);
  const variants = form.variants;
  if (variants) {
    const chosen = variants.options.find((o) => o.value === data[variants.key]);
    if (chosen) out = mapFields(chosen.fields, out, fn);
  }
  return out;
}
