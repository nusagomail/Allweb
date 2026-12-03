/**
 * Lapis kedua keamanan admin (BLUEPRINT §11): selain Cloudflare Access di edge,
 * Worker admin sendiri memverifikasi JWT di header `Cf-Access-Jwt-Assertion`.
 * Gagal tertutup: konfigurasi salah atau token tidak valid → tidak ada identitas.
 */
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';

export const ACCESS_JWT_HEADER = 'cf-access-jwt-assertion';

export const accessConfigSchema = z.object({
  /** Mis. `tim-anda.cloudflareaccess.com` (tanpa https://). */
  teamDomain: z.string().regex(/^[a-z0-9-]+\.cloudflareaccess\.com$/),
  /** Application Audience (AUD) tag dari aplikasi Access. */
  audience: z.string().regex(/^[a-f0-9]{64}$/),
});
export type AccessConfig = z.infer<typeof accessConfigSchema>;

const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.email(),
});
export type AccessIdentity = z.infer<typeof claimsSchema>;

const jwksCache = new Map<string, JWTVerifyGetKey>();

function remoteJwks(teamDomain: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(teamDomain);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
    jwksCache.set(teamDomain, jwks);
  }
  return jwks;
}

export interface VerifyOptions {
  /** Untuk tes: kunci lokal sebagai ganti JWKS dari Cloudflare. */
  keys?: JWTVerifyGetKey;
}

export async function verifyAccessRequest(
  request: Request,
  config: AccessConfig,
  options: VerifyOptions = {},
): Promise<AccessIdentity | null> {
  const token = request.headers.get(ACCESS_JWT_HEADER);
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, options.keys ?? remoteJwks(config.teamDomain), {
      issuer: `https://${config.teamDomain}`,
      audience: config.audience,
      algorithms: ['RS256'],
    });
    const claims = claimsSchema.safeParse(payload);
    return claims.success ? { sub: claims.data.sub, email: claims.data.email } : null;
  } catch {
    // Token kedaluwarsa, tanda tangan salah, aud/iss tidak cocok, dll.
    return null;
  }
}
