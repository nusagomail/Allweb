import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { importJWK, SignJWT, type JWK } from 'jose';

interface TestKey {
  teamDomain: string;
  audience: string;
  kid: string;
  privateKey: JWK;
}

const load = (): TestKey =>
  JSON.parse(readFileSync(join(import.meta.dirname, '.auth', 'key.json'), 'utf8')) as TestKey;

/** Token seperti yang dikirim Cloudflare Access (header `Cf-Access-Jwt-Assertion`). */
export async function accessToken(
  overrides: { email?: string; aud?: string; exp?: string } = {},
): Promise<string> {
  const key = load();
  return new SignJWT({ email: overrides.email ?? 'pemilik@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: key.kid })
    .setSubject('e2e-user')
    .setIssuer(`https://${key.teamDomain}`)
    .setAudience(overrides.aud ?? key.audience)
    .setIssuedAt()
    .setExpirationTime(overrides.exp ?? '10m')
    .sign(await importJWK(key.privateKey, 'RS256'));
}
