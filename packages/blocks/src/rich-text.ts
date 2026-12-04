/**
 * Rich text = dokumen JSON format Tiptap (dipakai blok `rich_text` dan, nanti, artikel blog).
 * Hanya node & mark di bawah yang diizinkan; HTML dirender oleh `richTextToHtml` dengan
 * escape penuh, jadi konten tidak pernah bisa menyisipkan HTML/skrip mentah.
 * Atribut tambahan dari editor (mis. `class`, `target`) dibuang saat validasi.
 */
import { z } from 'zod';

import { hrefSchema, isExternalHref } from './common';

const MAX_DEPTH = 8;

const markSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bold') }),
  z.object({ type: z.literal('italic') }),
  z.object({ type: z.literal('strike') }),
  z.object({ type: z.literal('code') }),
  z.object({ type: z.literal('link'), attrs: z.object({ href: hrefSchema }) }),
]);

const textSchema = z.object({
  type: z.literal('text'),
  text: z.string().min(1).max(10_000),
  marks: z.array(markSchema).max(5).optional(),
});
const hardBreakSchema = z.object({ type: z.literal('hardBreak') });
const inlineSchema = z.discriminatedUnion('type', [textSchema, hardBreakSchema]);
const inlineContent = z.array(inlineSchema).max(1000).optional();

export type RichTextMark = z.infer<typeof markSchema>;
export type RichTextInline = z.infer<typeof inlineSchema>;
export type RichTextNode =
  | { type: 'paragraph'; content?: RichTextInline[] | undefined }
  | { type: 'heading'; attrs: { level: 2 | 3 | 4 }; content?: RichTextInline[] | undefined }
  | { type: 'bulletList'; content: RichTextListItem[] }
  | {
      type: 'orderedList';
      attrs?: { start?: number | undefined } | undefined;
      content: RichTextListItem[];
    }
  | { type: 'blockquote'; content: RichTextNode[] }
  | { type: 'codeBlock'; content?: { type: 'text'; text: string }[] | undefined }
  | { type: 'horizontalRule' };
export interface RichTextListItem {
  type: 'listItem';
  content: RichTextNode[];
}
export interface RichTextDocument {
  type: 'doc';
  content: RichTextNode[];
}

const listItemSchema: z.ZodType<RichTextListItem> = z.lazy(() =>
  z.object({ type: z.literal('listItem'), content: z.array(nodeSchema).min(1).max(100) }),
);

const nodeSchema: z.ZodType<RichTextNode> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('paragraph'), content: inlineContent }),
    z.object({
      type: z.literal('heading'),
      attrs: z.object({ level: z.union([z.literal(2), z.literal(3), z.literal(4)]) }),
      content: inlineContent,
    }),
    z.object({ type: z.literal('bulletList'), content: z.array(listItemSchema).min(1).max(200) }),
    z.object({
      type: z.literal('orderedList'),
      attrs: z.object({ start: z.int().min(0).max(100_000).optional() }).optional(),
      content: z.array(listItemSchema).min(1).max(200),
    }),
    z.object({ type: z.literal('blockquote'), content: z.array(nodeSchema).min(1).max(100) }),
    z.object({
      type: z.literal('codeBlock'),
      content: z
        .array(z.object({ type: z.literal('text'), text: z.string().max(20_000) }))
        .max(100)
        .optional(),
    }),
    z.object({ type: z.literal('horizontalRule') }),
  ]),
);

function depth(nodes: readonly (RichTextNode | RichTextListItem)[], level = 1): number {
  let max = level;
  for (const node of nodes) {
    if (node.type === 'listItem' || node.type === 'blockquote') {
      max = Math.max(max, depth(node.content, level + 1));
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      max = Math.max(max, depth(node.content, level + 1));
    }
  }
  return max;
}

export const richTextSchema = z
  .object({ type: z.literal('doc'), content: z.array(nodeSchema).max(500) })
  .refine((doc) => depth(doc.content) <= MAX_DEPTH, { error: 'Struktur terlalu dalam' });

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

function renderInline(nodes: readonly RichTextInline[] | undefined): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '<br>';
      let html = escapeHtml(node.text);
      // Urutan tetap supaya HTML selalu tersusun rapi.
      const marks = node.marks ?? [];
      for (const type of ['code', 'strike', 'italic', 'bold'] as const) {
        if (marks.some((m) => m.type === type)) {
          const tag = { code: 'code', strike: 's', italic: 'em', bold: 'strong' }[type];
          html = `<${tag}>${html}</${tag}>`;
        }
      }
      const link = marks.find((m) => m.type === 'link');
      if (link) {
        const rel = isExternalHref(link.attrs.href) ? ' rel="noopener noreferrer"' : '';
        html = `<a href="${escapeHtml(link.attrs.href)}"${rel}>${html}</a>`;
      }
      return html;
    })
    .join('');
}

function renderNodes(nodes: readonly RichTextNode[]): string {
  return nodes.map(renderNode).join('');
}

function renderNode(node: RichTextNode): string {
  switch (node.type) {
    case 'paragraph':
      return `<p>${renderInline(node.content)}</p>`;
    case 'heading':
      return `<h${String(node.attrs.level)}>${renderInline(node.content)}</h${String(node.attrs.level)}>`;
    case 'bulletList':
      return `<ul>${node.content.map((li) => `<li>${renderNodes(li.content)}</li>`).join('')}</ul>`;
    case 'orderedList': {
      const start = node.attrs?.start;
      const attr = start !== undefined && start !== 1 ? ` start="${String(start)}"` : '';
      return `<ol${attr}>${node.content.map((li) => `<li>${renderNodes(li.content)}</li>`).join('')}</ol>`;
    }
    case 'blockquote':
      return `<blockquote>${renderNodes(node.content)}</blockquote>`;
    case 'codeBlock':
      return `<pre><code>${escapeHtml((node.content ?? []).map((t) => t.text).join(''))}</code></pre>`;
    case 'horizontalRule':
      return '<hr>';
  }
}

/** HTML aman dari dokumen yang SUDAH lolos `richTextSchema`. */
export function richTextToHtml(doc: RichTextDocument): string {
  return renderNodes(doc.content);
}

/**
 * Editor teks sederhana di admin (sebelum editor lengkap, tugas 14): dokumen hanya berisi
 * paragraf teks polos tanpa format → bisa diedit sebagai teks biasa tanpa kehilangan apa pun.
 */
export function isPlainTextDoc(doc: unknown): boolean {
  const parsed = richTextSchema.safeParse(doc);
  if (!parsed.success) return false;
  return parsed.data.content.every(
    (node) =>
      node.type === 'paragraph' &&
      (node.content ?? []).every(
        (inline) => inline.type === 'hardBreak' || !inline.marks || inline.marks.length === 0,
      ),
  );
}

/** Dokumen → teks; paragraf dipisah baris kosong, baris baru di dalam paragraf = hardBreak. */
export function richTextToPlainText(doc: unknown): string {
  const parsed = richTextSchema.safeParse(doc);
  if (!parsed.success) return '';
  const inlineText = (content: RichTextInline[] | undefined) =>
    (content ?? []).map((i) => (i.type === 'text' ? i.text : '\n')).join('');
  const block = (node: RichTextNode): string => {
    switch (node.type) {
      case 'paragraph':
      case 'heading':
        return inlineText(node.content);
      case 'bulletList':
      case 'orderedList':
        return node.content.map((li) => li.content.map(block).join('\n')).join('\n');
      case 'blockquote':
        return node.content.map(block).join('\n\n');
      case 'codeBlock':
        return (node.content ?? []).map((t) => t.text).join('');
      case 'horizontalRule':
        return '';
    }
  };
  return parsed.data.content
    .map(block)
    .filter((t) => t !== '')
    .join('\n\n');
}

/** Teks → dokumen paragraf. */
export function plainTextToRichText(text: string): RichTextDocument {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    type: 'doc',
    content: paragraphs.map((p) => ({
      type: 'paragraph',
      content: p.split('\n').flatMap((line, i): RichTextInline[] => {
        const parts: RichTextInline[] = i > 0 ? [{ type: 'hardBreak' }] : [];
        return line ? [...parts, { type: 'text', text: line }] : parts;
      }),
    })),
  };
}
