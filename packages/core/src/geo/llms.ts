/**
 * `llms.txt` (BLUEPRINT §9 GEO, format https://llmstxt.org): ringkasan situs dalam Markdown
 * untuk mesin AI: judul, ringkasan, info bisnis, lalu daftar tautan penting per bagian.
 * Fungsi murni; datanya dikumpulkan oleh rute `apps/web`.
 */

export interface LlmsLink {
  title: string;
  url: string;
  /** Keterangan singkat (deskripsi halaman / ringkasan artikel). */
  note?: string | null | undefined;
}

export interface LlmsSection {
  title: string;
  links: readonly LlmsLink[];
}

export interface LlmsInput {
  title: string;
  /** Ringkasan satu-dua kalimat (jadi blockquote). */
  summary?: string | null | undefined;
  /** Baris info tambahan (mis. "Alamat: ..."), jadi daftar. */
  details?: readonly string[] | undefined;
  sections: readonly LlmsSection[];
  /** Bagian "Optional": boleh dilewati AI bila konteks terbatas. */
  optional?: readonly LlmsLink[] | undefined;
}

export const LLMS_NOTE_MAX = 200;

/** Satu baris: tanpa baris baru/karakter kontrol, spasi dirapikan. */
export function llmsLine(s: string, max = 300): string {
  const one = s
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}

/** Teks tautan Markdown: kurung siku & backslash di-escape. */
const linkText = (s: string): string => llmsLine(s, 150).replace(/[\\[\]]/g, (c) => `\\${c}`);
/** URL dalam `( )`: spasi & kurung di-encode supaya tautan tidak putus. */
const linkUrl = (u: string): string =>
  u.replace(/[\s()<>]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

function linkLine(link: LlmsLink): string {
  const note = link.note ? llmsLine(link.note, LLMS_NOTE_MAX) : '';
  return `- [${linkText(link.title)}](${linkUrl(link.url)})${note ? `: ${note}` : ''}`;
}

export function llmsTxt(input: LlmsInput): string {
  const out: string[] = [`# ${llmsLine(input.title, 150)}`];
  const summary = input.summary ? llmsLine(input.summary, 500) : '';
  if (summary) out.push('', `> ${summary}`);
  const details = (input.details ?? []).map((d) => llmsLine(d)).filter((d) => d !== '');
  if (details.length > 0) out.push('', ...details.map((d) => `- ${d}`));
  for (const section of input.sections) {
    if (section.links.length === 0) continue;
    out.push('', `## ${llmsLine(section.title, 100)}`, '', ...section.links.map(linkLine));
  }
  if (input.optional?.length) out.push('', '## Optional', '', ...input.optional.map(linkLine));
  return `${out.join('\n')}\n`;
}
