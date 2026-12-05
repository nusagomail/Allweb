/**
 * Token pengunjung (ADR 0033). Dibuat server saat percakapan dimulai, disimpan di browser
 * pengunjung; D1 hanya menyimpan hash SHA-256. Dikirim lewat subprotocol WebSocket (bukan URL),
 * supaya tidak tercatat di log URL.
 */

/** Subprotocol yang dipakai klien & dijawab server. */
export const CHAT_PROTOCOL = 'allweb-chat.v1';
const TOKEN_PREFIX = 'token.';
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 byte acak → 43 karakter base64url (aman sebagai token subprotocol). */
export function newVisitorToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const isVisitorToken = (v: unknown): v is string =>
  typeof v === 'string' && TOKEN_PATTERN.test(v);

/** Protokol yang diminta klien (header `Sec-WebSocket-Protocol`). */
export function parseProtocols(header: string | null): string[] {
  return (header ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

/** Token dari daftar subprotocol; `null` bila protokol chat tidak diminta atau token tidak sah. */
export function tokenFromProtocols(header: string | null): string | null {
  const list = parseProtocols(header);
  if (!list.includes(CHAT_PROTOCOL)) return null;
  const entry = list.find((p) => p.startsWith(TOKEN_PREFIX));
  const token = entry?.slice(TOKEN_PREFIX.length);
  return isVisitorToken(token) ? token : null;
}

/** Subprotocol untuk klien: `[CHAT_PROTOCOL, 'token.<token>']`. */
export const visitorProtocols = (token: string): string[] => [
  CHAT_PROTOCOL,
  `${TOKEN_PREFIX}${token}`,
];

/** Perbandingan dua hash hex dengan waktu konstan. */
export function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
