import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  BLOCK_FORMS,
  BLOCK_STARTERS,
  BLOCK_TYPES,
  BLOCK_VERSIONS,
  blockDataSchemas,
  parseBlock,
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
      if (form.variants) {
        const { key, options } = form.variants;
        const json = z.toJSONSchema(blockDataSchemas[type], { io: 'input' }) as {
          oneOf: { properties: Record<string, { const?: string }> }[];
        };
        expect(
          options.map((v) => v.value),
          type,
        ).toEqual(json.oneOf.map((o) => o.properties[key]?.const));
        json.oneOf.forEach((o, i) => {
          const expected = Object.keys(o.properties)
            .filter((k) => k !== key)
            .sort();
          const option = options[i];
          expect(
            [...keysOf(form.fields), ...keysOf(option?.fields ?? [])].sort(),
            `${type}/${String(i)}`,
          ).toEqual(expected);
          // Nilai awal varian hanya memakai isian varian itu.
          for (const k of Object.keys(option?.starter ?? {}))
            expect(keysOf(option?.fields ?? []), `${type}/${String(i)}.${k}`).toContain(k);
        });
        for (const k of form.variants.keep)
          expect(
            options.every((o) => o.fields.some((f) => f.key === k)),
            k,
          ).toBe(true);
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
              BLOCK_FORMS[type].variants.key,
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
