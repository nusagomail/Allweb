/**
 * Verifikasi token Cloudflare Turnstile di server (siteverify).
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */
import { z } from 'zod';

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Kunci uji resmi Cloudflare (publik, bukan rahasia). Dipakai lokal, tes, dan staging
 * sampai pemilik membuat widget sungguhan. Widget uji selalu menghasilkan DUMMY_TOKEN.
 */
export const TURNSTILE_TEST_KEYS = {
  siteKeyPass: '1x00000000000000000000AA',
  secretPass: '1x0000000000000000000000000000000AA',
  secretFail: '2x0000000000000000000000000000000AA',
  dummyToken: 'XXXX.DUMMY.TOKEN.XXXX',
} as const;

const siteverifyResponse = z.object({ success: z.boolean() });

export interface VerifyTurnstileInput {
  secret: string;
  token: string;
  remoteIp?: string | undefined;
  fetch?: typeof fetch;
}

/** `true` hanya bila Cloudflare menyatakan token sah. Gangguan jaringan = gagal (fail closed). */
export async function verifyTurnstile(input: VerifyTurnstileInput): Promise<boolean> {
  // Kunci uji punya perilaku tetap; tidak perlu jaringan (tes & dev offline).
  if (input.secret === TURNSTILE_TEST_KEYS.secretPass) {
    return input.token === TURNSTILE_TEST_KEYS.dummyToken;
  }
  if (input.secret === TURNSTILE_TEST_KEYS.secretFail) return false;

  const body = new URLSearchParams({ secret: input.secret, response: input.token });
  if (input.remoteIp) body.set('remoteip', input.remoteIp);
  try {
    const res = await (input.fetch ?? fetch)(TURNSTILE_VERIFY_URL, { method: 'POST', body });
    if (!res.ok) return false;
    const parsed = siteverifyResponse.safeParse(await res.json());
    return parsed.success && parsed.data.success;
  } catch {
    return false;
  }
}
