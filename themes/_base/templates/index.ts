// Template halaman tema _base. Tema lain boleh mengganti sebagian (fallback per template).
import BlogListView from './BlogListView.astro';
import CartView from './CartView.astro';
import CheckoutView from './CheckoutView.astro';
import NotFoundView from './NotFoundView.astro';
import OrderView from './OrderView.astro';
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
  cart: CartView,
  checkout: CheckoutView,
  order: OrderView,
  notFound: NotFoundView,
};
export type Templates = typeof templates;
