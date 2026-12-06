// Template halaman tema _base. Tema lain boleh mengganti sebagian (fallback per template).
import BlogListView from './BlogListView.astro';
import NotFoundView from './NotFoundView.astro';
import PageView from './PageView.astro';
import PostView from './PostView.astro';
import ProductListView from './ProductListView.astro';
import ProductView from './ProductView.astro';

export const templates = {
  page: PageView,
  blogList: BlogListView,
  post: PostView,
  shopList: ProductListView,
  product: ProductView,
  notFound: NotFoundView,
};
export type Templates = typeof templates;
