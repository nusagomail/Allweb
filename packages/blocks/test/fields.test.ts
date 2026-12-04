import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  BLOCK_FORMS,
  BLOCK_STARTERS,
  BLOCK_TYPES,
  BLOCK_VERSIONS,
  blockDataSchemas,
  isPlainTextDoc,
  parseBlock,
  plainTextToRichText,
  richTextToPlainText,
  type FieldSpec,
} from '../src';

/** Kunci properti schema objek (mengikuti optional/default). */
function objectKeys(schema: z.ZodType): string[] {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as {
    properties?: Record<string, unknown>;
  };
  return Object.keys(json.properties ?? {}).sort();
}

const keysOf = (fields: readonly FieldSpec[]) => fields.map((f) => f.key).sort();

describe('formulir editor blok', () => {
  it('setiap tipe blok punya formulir, field sama persis dengan schema', () => {
    for (const type of BLOCK_TYPES) {
      const form = BLOCK_FORMS[type];
      expect(form.label, type).toBeTruthy();
      if (type === 'embed') {
        const variants = form.variants?.options ?? [];
        const json = z.toJSONSchema(blockDataSchemas.embed, { io: 'input' }) as {
          oneOf: { properties: Record<string, { const?: string }> }[];
        };
        expect(variants.map((v) => v.value)).toEqual(
          json.oneOf.map((o) => o.properties['provider']?.const),
        );
        json.oneOf.forEach((o, i) => {
          const expected = Object.keys(o.properties)
            .filter((k) => k !== 'provider')
            .sort();
          expect(keysOf(variants[i]?.fields ?? []), `embed/${String(i)}`).toEqual(expected);
        });
        continue;
      }
      expect(keysOf(form.fields), type).toEqual(objectKeys(blockDataSchemas[type]));
    }
  });

  it('data awal blok berbentuk benar (hanya kurang isian wajib)', () => {
    for (const type of BLOCK_TYPES) {
      const starter = BLOCK_STARTERS[type];
      const allowed = new Set([
        ...BLOCK_FORMS[type].fields.map((f) => f.key),
        ...(BLOCK_FORMS[type].variants
          ? [
              'provider',
              ...BLOCK_FORMS[type].variants.options.flatMap((o) => o.fields.map((f) => f.key)),
            ]
          : []),
      ]);
      for (const key of Object.keys(starter)) expect(allowed.has(key), `${type}.${key}`).toBe(true);
    }
    // Blok yang tidak punya isian wajib langsung valid.
    expect(() =>
      parseBlock({
        id: 'k',
        type: 'contact_form',
        v: BLOCK_VERSIONS.contact_form,
        data: BLOCK_STARTERS.contact_form,
      }),
    ).not.toThrow();
    expect(() =>
      parseBlock({ id: 'p', type: 'post_list', v: 1, data: BLOCK_STARTERS.post_list }),
    ).not.toThrow();
  });
});

describe('teks polos ↔ rich text', () => {
  it('bolak-balik tanpa kehilangan isi', () => {
    const text = 'Paragraf satu.\nBaris kedua.\n\nParagraf dua.';
    const doc = plainTextToRichText(text);
    expect(isPlainTextDoc(doc)).toBe(true);
    expect(richTextToPlainText(doc)).toBe(text);
    expect(parseBlock({ id: 't', type: 'rich_text', v: 1, data: { doc } }).type).toBe('rich_text');
    expect(plainTextToRichText('  \n\n ')).toEqual({ type: 'doc', content: [] });
  });

  it('dokumen berformat dikenali (supaya tidak hilang tanpa sengaja)', () => {
    const formatted = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Judul' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'tebal', marks: [{ type: 'bold' }] }],
        },
      ],
    };
    expect(isPlainTextDoc(formatted)).toBe(false);
    expect(richTextToPlainText(formatted)).toBe('Judul\n\ntebal');
    expect(isPlainTextDoc({ type: 'doc', content: [] })).toBe(true);
    expect(isPlainTextDoc('bukan dokumen')).toBe(false);
  });
});
