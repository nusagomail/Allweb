# apps/web

Worker publik yang melayani **semua** domain website (BLUEPRINT §5). Astro SSR + Svelte + adapter Cloudflare.

```sh
pnpm --filter @allweb/web dev      # server lokal (runtime workerd)
pnpm --filter @allweb/web build
pnpm --filter @allweb/web preview
```
