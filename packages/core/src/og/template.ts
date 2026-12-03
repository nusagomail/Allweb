/**
 * Templat gambar Open Graph (1200×630) sebagai SVG. Tanpa layout engine: teks dibungkus
 * berdasarkan perkiraan lebar karakter font Inter Bold (cukup akurat untuk huruf Latin).
 */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_FONT_FAMILY = 'Inter';

export interface OgColors {
  bg: string;
  text: string;
  accent: string;
  muted: string;
}

export interface OgTemplateInput {
  title: string;
  siteName: string;
  /** Baris kecil di atas judul, mis. "Blog" atau tanggal. */
  eyebrow?: string | undefined;
  /** Domain yang ditampilkan di bawah, mis. `contoh.id`. */
  host: string;
  colors: OgColors;
}

const escapeXml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Lebar rata-rata karakter Inter Bold relatif terhadap ukuran font. */
const AVG_CHAR = 0.58;

/**
 * Bungkus teks menjadi baris dengan lebar maksimal `maxWidth` px pada `fontSize`.
 * Lebih dari `maxLines` → baris terakhir dipotong dengan "…".
 */
export function wrapText(
  text: string,
  { fontSize, maxWidth, maxLines }: { fontSize: number; maxWidth: number; maxLines: number },
): string[] {
  const maxChars = Math.max(4, Math.floor(maxWidth / (fontSize * AVG_CHAR)));
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const raw of words) {
    // Kata yang terlalu panjang dipecah paksa.
    const chunks = raw.match(new RegExp(`.{1,${String(maxChars)}}`, 'gu')) ?? [raw];
    for (const word of chunks) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) current = next;
      else {
        if (current) lines.push(current);
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1] ?? '';
  kept[maxLines - 1] = `${last.slice(0, Math.max(1, maxChars - 1)).replace(/[\s,.;:–-]+$/, '')}…`;
  return kept;
}

/** Pilih ukuran judul: makin panjang makin kecil, tetap maks. 3 baris. */
function titleLayout(title: string): { fontSize: number; lines: string[] } {
  const maxWidth = OG_WIDTH - 160;
  for (const fontSize of [76, 64, 54]) {
    const lines = wrapText(title, { fontSize, maxWidth, maxLines: 99 });
    if (lines.length <= 3) return { fontSize, lines };
  }
  return { fontSize: 54, lines: wrapText(title, { fontSize: 54, maxWidth, maxLines: 3 }) };
}

export function ogSvg(input: OgTemplateInput): string {
  const { colors } = input;
  const { fontSize, lines } = titleLayout(input.title);
  const lineHeight = Math.round(fontSize * 1.18);
  const blockHeight = lineHeight * lines.length;
  const firstBaseline = Math.round((OG_HEIGHT - blockHeight) / 2 + fontSize * 0.9);
  const site = wrapText(input.siteName, { fontSize: 34, maxWidth: 820, maxLines: 1 })[0] ?? '';
  const eyebrow = input.eyebrow
    ? (wrapText(input.eyebrow, { fontSize: 28, maxWidth: 1040, maxLines: 1 })[0] ?? '')
    : '';
  const host = wrapText(input.host, { fontSize: 28, maxWidth: 1040, maxLines: 1 })[0] ?? '';

  const text = (x: number, y: number, size: number, fill: string, value: string) =>
    `<text x="${String(x)}" y="${String(y)}" font-family="${OG_FONT_FAMILY}" font-weight="700" font-size="${String(size)}" fill="${fill}">${escapeXml(value)}</text>`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(OG_WIDTH)}" height="${String(OG_HEIGHT)}" viewBox="0 0 ${String(OG_WIDTH)} ${String(OG_HEIGHT)}">`,
    `<rect width="${String(OG_WIDTH)}" height="${String(OG_HEIGHT)}" fill="${colors.bg}"/>`,
    `<rect x="0" y="0" width="24" height="${String(OG_HEIGHT)}" fill="${colors.accent}"/>`,
    text(80, 104, 34, colors.accent, site),
    eyebrow ? text(80, firstBaseline - fontSize - 24, 28, colors.muted, eyebrow) : '',
    ...lines.map((line, i) =>
      text(80, firstBaseline + i * lineHeight, fontSize, colors.text, line),
    ),
    text(80, OG_HEIGHT - 64, 28, colors.muted, host),
    '</svg>',
  ].join('');
}
