import type { AccessIdentity } from '@allweb/auth';

declare global {
  namespace App {
    interface Locals {
      /** Identitas admin dari JWT Cloudflare Access (diisi oleh middleware). */
      user: AccessIdentity;
    }
  }
}
