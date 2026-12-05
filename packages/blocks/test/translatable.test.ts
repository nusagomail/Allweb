import { describe, expect, it } from 'vitest';

import { DEMO_BLOCKS } from '../src/demo';
import { parseBlock } from '../src/parse';
import { mapBlockText, mapDocText } from '../src/translatable';

const demo = DEMO_BLOCKS.id;

describe('mapBlockText', () => {
  it('identitas: data tidak berubah', () => {
    for (const b of demo) {
      expect(mapBlockText(b.type, b.data as Record<string, unknown>, (s) => s)).toEqual(b.data);
    }
  });

  it('hanya teks yang disentuh: hasil tetap valid, tautan & pilihan tidak ikut', () => {
    const collected: string[] = [];
    for (const b of demo) {
      const data = mapBlockText(b.type, b.data, (s) => {
        collected.push(s);
        return s.toUpperCase();
      });
      expect(() => parseBlock({ ...b, data })).not.toThrow();
    }
    expect(collected.length).toBeGreaterThan(20);
    expect(collected.some((s) => /^(https?:|\/)/.test(s))).toBe(false);
    expect(collected).not.toContain('primary');
    expect(collected).not.toContain('loan_calculator');
  });

  it('isi varian (alat interaktif) ikut diterjemahkan', () => {
    const tool = demo.find((b) => b.type === 'tool');
    expect(tool).toBeDefined();
    if (!tool) return;
    const seen: string[] = [];
    mapBlockText(tool.type, tool.data, (s) => {
      seen.push(s);
      return s;
    });
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe('mapDocText', () => {
  it('mengganti node teks, mempertahankan tanda format; teks kosong dilewati', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Halo ' },
            { type: 'text', text: 'dunia', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' ' },
          ],
        },
      ],
    };
    const out = mapDocText(doc, (s) => `[${s}]`) as typeof doc;
    expect(out.content[0]?.content).toEqual([
      { type: 'text', text: '[Halo ]' },
      { type: 'text', text: '[dunia]', marks: [{ type: 'bold' }] },
      { type: 'text', text: ' ' },
    ]);
    expect(doc.content[0]?.content[0]?.text).toBe('Halo ');
  });
});
