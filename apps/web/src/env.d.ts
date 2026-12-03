import type { ResolvedSite } from '@allweb/core';

declare global {
  namespace App {
    interface Locals {
      /** Situs pemilik hostname request (diisi tenant resolver di middleware). */
      site: ResolvedSite;
      /** Versi konten situs; bagian dari cache key HTML (BLUEPRINT §5). */
      contentVersion: number;
    }
  }
}
