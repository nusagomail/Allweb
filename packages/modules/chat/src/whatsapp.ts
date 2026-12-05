/** Tautan pengalihan ke WhatsApp (`wa.me`), dengan teks awal opsional. */
export function whatsappLink(number: string, text?: string): string | null {
  if (!/^[1-9]\d{7,14}$/.test(number)) return null;
  const query = text ? `?text=${encodeURIComponent(text.slice(0, 500))}` : '';
  return `https://wa.me/${number}${query}`;
}
