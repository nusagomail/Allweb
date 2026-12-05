// Komponen render blok tema _base. Tema lain cukup mengekspor blok yang ingin diganti;
// sisanya otomatis memakai daftar ini (lihat apps/web/src/themes/registry.ts).
import type { BlockType } from '@allweb/blocks';
import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

import AnimatedSection from './AnimatedSection.astro';
import ContactForm from './ContactForm.astro';
import Cta from './Cta.astro';
import Embed from './Embed.astro';
import Faq from './Faq.astro';
import Features from './Features.astro';
import Gallery from './Gallery.astro';
import Hero from './Hero.astro';
import Image from './Image.astro';
import LogoCloud from './LogoCloud.astro';
import PostList from './PostList.astro';
import RichText from './RichText.astro';
import Stats from './Stats.astro';
import Testimonials from './Testimonials.astro';
import Tool from './Tool.astro';
import Video from './Video.astro';

/** Komponen blok menerima props `{ block, ctx, first }`. */
export type BlockComponent = AstroComponentFactory;
export type BlockComponents = Record<BlockType, BlockComponent>;

export const blocks: BlockComponents = {
  hero: Hero,
  rich_text: RichText,
  image: Image,
  gallery: Gallery,
  features: Features,
  cta: Cta,
  testimonials: Testimonials,
  faq: Faq,
  contact_form: ContactForm,
  post_list: PostList,
  stats: Stats,
  logo_cloud: LogoCloud,
  embed: Embed,
  video: Video,
  tool: Tool,
  animated_section: AnimatedSection,
};
