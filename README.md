# Allweb

Platform multi-website: satu repo, satu Worker publik yang melayani banyak domain, dan satu dashboard admin.

- **Apa yang dibangun:** [BLUEPRINT.md](BLUEPRINT.md)
- **Cara & urutan kerja:** [WORKPLAN.md](WORKPLAN.md)
- **Status:** [docs/PROGRESS.md](docs/PROGRESS.md)
- **Keputusan arsitektur:** [docs/decisions/](docs/decisions/)

## Perintah dasar

Butuh Node.js ≥ 22.23 dan pnpm (versinya dikunci lewat `packageManager`; aktifkan dengan `corepack enable`).

```sh
pnpm install        # pasang dependency
pnpm check          # format + lint + typecheck
pnpm format         # rapikan format kode
```
