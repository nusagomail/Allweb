// Blok khas Samudra. Blok lain otomatis memakai _base (apps/web/src/themes/registry.ts).
import type { BlockComponents } from '@allweb/theme-base/blocks';

import Hero from './Hero.astro';

export const blocks: Partial<BlockComponents> = { hero: Hero };
