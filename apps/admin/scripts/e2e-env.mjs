// Siapkan lingkungan tes E2E admin (ADR 0014): pasangan kunci RSA BARU setiap kali jalan.
// - .dev.vars (diabaikan git): APP_ENV=test + JWKS publik → Worker menerima token tes.
// - e2e/.auth/key.json (diabaikan git): kunci privat untuk menandatangani token di tes.
// Tidak ada kunci yang disimpan di repo; production/staging tidak pernah membaca ACCESS_TEST_JWKS.
import { mkdirSync, writeFileSync } from 'node:fs';

import { exportJWK, generateKeyPair } from 'jose';

const teamDomain = 'tes-e2e.cloudflareaccess.com';
const audience = 'e'.repeat(64);
const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
const kid = 'e2e';
const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid, alg: 'RS256' }] };

writeFileSync(
  '.dev.vars',
  [
    '# Dibuat otomatis oleh scripts/e2e-env.mjs untuk tes E2E. Jangan diedit.',
    'APP_ENV=test',
    `ACCESS_TEAM_DOMAIN=${teamDomain}`,
    `ACCESS_AUD=${audience}`,
    `ACCESS_TEST_JWKS=${JSON.stringify(jwks)}`,
    // Situs publik lokal (apps/web) untuk tautan pratinjau.
    'PREVIEW_ORIGIN_TEMPLATE=http://{host}:4329',
    // AI palsu (tanpa jaringan/biaya). Batas kuota dites di unit test @allweb/module-ai.
    'AI_PROVIDER=fake',
    'AI_DAILY_LIMIT=1000',
    '',
  ].join('\n'),
);
mkdirSync('e2e/.auth', { recursive: true });
writeFileSync(
  'e2e/.auth/key.json',
  JSON.stringify({ teamDomain, audience, kid, privateKey: await exportJWK(privateKey) }),
);
