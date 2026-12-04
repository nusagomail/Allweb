/**
 * Pencatatan audit dari halaman/endpoint admin (BLUEPRINT §11). Aktor selalu diambil dari
 * identitas Access yang sudah diverifikasi middleware, bukan dari input form.
 */
import { createDb, recordAudit, type AuditInput, type AuditLogEntry } from '@allweb/db';
import type { APIContext } from 'astro';
import { env } from 'cloudflare:workers';

export function audit(
  context: Pick<APIContext, 'locals'>,
  entry: Omit<AuditInput, 'actor'>,
): Promise<AuditLogEntry> {
  return recordAudit(createDb(env.DB), { ...entry, actor: context.locals.user.email });
}
