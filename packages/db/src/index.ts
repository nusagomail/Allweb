// Paket database: skema Drizzle, migrasi, dan helper query yang selalu di-scope siteId.
export { createDb, type Db } from './client';
export { newId, siteIdSchema, toSiteId, type SiteId } from './ids';
export {
  createSite,
  findPrimaryHostname,
  findSiteByHostname,
  getSiteById,
  getSiteBySlug,
  listAuditLog,
  listPrimaryHostnames,
  listSites,
  recordAudit,
  type AuditListOptions,
} from './platform';
export {
  forSite,
  type FindManyOptions,
  type ScopedInsert,
  type ScopedUpdate,
  type SiteScope,
  type SiteScopedTable,
} from './scoped';
export * from './schema';
export * from './validation';
