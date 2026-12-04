import type { AccessIdentity } from '@allweb/auth';

import type { AdminTheme } from './lib/theme';

declare global {
  namespace App {
    interface Locals {
      /** Identitas admin dari JWT Cloudflare Access (diisi oleh middleware). */
      user: AccessIdentity;
      /** Pilihan mode warna dari cookie (`system` bila belum memilih). */
      theme: AdminTheme;
    }
  }
}
