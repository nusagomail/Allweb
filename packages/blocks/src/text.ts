/** Teks polos → paragraf (dipisah baris kosong); baris tunggal tetap satu paragraf. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}
