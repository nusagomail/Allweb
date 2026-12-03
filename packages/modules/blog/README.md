# modules/blog (`@allweb/module-blog`)

Modul blog, aktif per situs lewat `sites.modules.blog = true`.

- `matchBlogRoute(path)` / `blogPath(route)`: URL blog (ADR 0008).
- `listPosts`, `getPost`, `findTerm`: query publik, selalu lewat `forSite`. Artikel tampil bila
  `published`, `published_at` ≤ sekarang (terjadwal otomatis), dan punya terjemahan di bahasa itu.
- Tampilan ada di tema (`themes/_base/blog/`).
