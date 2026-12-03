import { describe, expect, it } from 'vitest';

import { richTextSchema, richTextToHtml } from '../src';

const render = (doc: unknown) => richTextToHtml(richTextSchema.parse(doc));
const p = (...content: unknown[]) => ({ type: 'paragraph', content });
const text = (t: string, marks?: unknown[]) => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
});

describe('rich text', () => {
  it('merender node & mark yang diizinkan', () => {
    const html = render({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [text('Judul')] },
        p(text('Tebal', [{ type: 'bold' }]), text(' & '), text('miring', [{ type: 'italic' }])),
        p(text('a'), { type: 'hardBreak' }, text('b')),
        {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [p(text('satu'))] }],
        },
        {
          type: 'orderedList',
          attrs: { start: 3 },
          content: [{ type: 'listItem', content: [p(text('tiga'))] }],
        },
        { type: 'blockquote', content: [p(text('kutipan'))] },
        { type: 'codeBlock', content: [{ type: 'text', text: 'a < b' }] },
        { type: 'horizontalRule' },
      ],
    });
    expect(html).toBe(
      '<h2>Judul</h2><p><strong>Tebal</strong> &amp; <em>miring</em></p><p>a<br>b</p>' +
        '<ul><li><p>satu</p></li></ul><ol start="3"><li><p>tiga</p></li></ol>' +
        '<blockquote><p>kutipan</p></blockquote><pre><code>a &lt; b</code></pre><hr>',
    );
  });

  it('link: internal tanpa rel, eksternal dengan rel noopener; atribut lain dibuang', () => {
    const html = render({
      type: 'doc',
      content: [
        p(
          text('dalam', [
            { type: 'link', attrs: { href: '/kontak', class: 'x', target: '_blank' } },
          ]),
          text('luar', [{ type: 'link', attrs: { href: 'https://contoh.com/?a=1&b="2"' } }]),
        ),
      ],
    });
    expect(html).toBe(
      '<p><a href="/kontak">dalam</a><a href="https://contoh.com/?a=1&amp;b=&quot;2&quot;" rel="noopener noreferrer">luar</a></p>',
    );
  });

  it('tidak pernah meloloskan HTML mentah', () => {
    const html = render({
      type: 'doc',
      content: [p(text('<script>alert("x")</script><img src=x onerror=alert(1)>'))],
    });
    expect(html).not.toMatch(/<script|<img/);
    expect(html).toContain('&lt;script&gt;');
  });

  it.each([
    ['link javascript:', p(text('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]))],
    ['heading h1', { type: 'heading', attrs: { level: 1 }, content: [text('x')] }],
    ['node tak dikenal', { type: 'html', content: '<b>x</b>' }],
    ['mark tak dikenal', p(text('x', [{ type: 'script' }]))],
    ['list kosong', { type: 'bulletList', content: [] }],
  ])('menolak %s', (_name, node) => {
    expect(richTextSchema.safeParse({ type: 'doc', content: [node] }).success).toBe(false);
  });

  it('menolak struktur terlalu dalam', () => {
    let node: unknown = p(text('x'));
    for (let i = 0; i < 10; i++) node = { type: 'blockquote', content: [node] };
    expect(richTextSchema.safeParse({ type: 'doc', content: [node] }).success).toBe(false);
  });
});
