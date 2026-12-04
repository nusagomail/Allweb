import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  ACCESS_JWT_HEADER,
  accessConfigSchema,
  testKeysFromEnv,
  verifyAccessRequest,
  type AccessConfig,
} from '../src';

const config: AccessConfig = {
  teamDomain: 'contoh-tim.cloudflareaccess.com',
  audience: 'a'.repeat(64),
};

type Keys = Awaited<ReturnType<typeof generateKeyPair>>;
let good: Keys;
let evil: Keys;
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  good = await generateKeyPair('RS256');
  evil = await generateKeyPair('RS256');
  const jwk: JWK = { ...(await exportJWK(good.publicKey)), kid: 'k1', alg: 'RS256' };
  keys = createLocalJWKSet({ keys: [jwk] });
});

async function token(
  overrides: { iss?: string; aud?: string; exp?: string; email?: string; key?: Keys } = {},
): Promise<string> {
  return new SignJWT({ email: overrides.email ?? 'pemilik@contoh.id' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject('user-1')
    .setIssuer(overrides.iss ?? `https://${config.teamDomain}`)
    .setAudience(overrides.aud ?? config.audience)
    .setIssuedAt()
    .setExpirationTime(overrides.exp ?? '5m')
    .sign((overrides.key ?? good).privateKey);
}

function req(jwt?: string): Request {
  return new Request('https://admin.test/', jwt ? { headers: { [ACCESS_JWT_HEADER]: jwt } } : {});
}

describe('verifyAccessRequest', () => {
  it('menerima token Access yang valid', async () => {
    await expect(verifyAccessRequest(req(await token()), config, { keys })).resolves.toEqual({
      sub: 'user-1',
      email: 'pemilik@contoh.id',
    });
  });

  it('menolak request tanpa header', async () => {
    await expect(verifyAccessRequest(req(), config, { keys })).resolves.toBeNull();
  });

  it('menolak token sampah', async () => {
    await expect(verifyAccessRequest(req('bukan.jwt.valid'), config, { keys })).resolves.toBeNull();
  });

  it('menolak audience aplikasi lain', async () => {
    const jwt = await token({ aud: 'b'.repeat(64) });
    await expect(verifyAccessRequest(req(jwt), config, { keys })).resolves.toBeNull();
  });

  it('menolak issuer tim lain', async () => {
    const jwt = await token({ iss: 'https://tim-lain.cloudflareaccess.com' });
    await expect(verifyAccessRequest(req(jwt), config, { keys })).resolves.toBeNull();
  });

  it('menolak token kedaluwarsa', async () => {
    const jwt = await token({ exp: '-1m' });
    await expect(verifyAccessRequest(req(jwt), config, { keys })).resolves.toBeNull();
  });

  it('menolak tanda tangan dari kunci lain', async () => {
    const jwt = await token({ key: evil });
    await expect(verifyAccessRequest(req(jwt), config, { keys })).resolves.toBeNull();
  });

  it('menolak token tanpa email valid', async () => {
    const jwt = await token({ email: 'bukan-email' });
    await expect(verifyAccessRequest(req(jwt), config, { keys })).resolves.toBeNull();
  });
});

describe('accessConfigSchema', () => {
  it('menolak konfigurasi kosong/salah (gagal tertutup)', () => {
    expect(accessConfigSchema.safeParse({ teamDomain: '', audience: '' }).success).toBe(false);
    expect(
      accessConfigSchema.safeParse({
        teamDomain: 'https://x.cloudflareaccess.com',
        audience: 'a'.repeat(64),
      }).success,
    ).toBe(false);
    expect(accessConfigSchema.safeParse(config).success).toBe(true);
  });
});

describe('kunci tes lokal (ADR 0014)', () => {
  const request = (jwt: string) =>
    new Request('https://admin.contoh.id/', { headers: { [ACCESS_JWT_HEADER]: jwt } });

  it('hanya aktif saat APP_ENV=test dengan JWKS valid', async () => {
    const jwks = JSON.stringify({
      keys: [{ ...(await exportJWK(good.publicKey)), kid: 'k1', alg: 'RS256' }],
    });
    const testKeys = testKeysFromEnv('test', jwks);
    expect(testKeys).toBeDefined();
    const user = await verifyAccessRequest(
      request(await token()),
      config,
      testKeys ? { keys: testKeys } : {},
    );
    expect(user?.email).toBe('pemilik@contoh.id');

    for (const env of ['production', 'staging', 'preview', undefined]) {
      expect(testKeysFromEnv(env, jwks), String(env)).toBeUndefined();
    }
    expect(testKeysFromEnv('test', '{rusak')).toBeUndefined();
    expect(testKeysFromEnv('test', '{"keys":[]}')).toBeUndefined();
    expect(testKeysFromEnv('test', undefined)).toBeUndefined();
  });
});
