// Template halaman tema _base. Tema lain boleh mengganti sebagian (fallback per template).
import BlogListView from './BlogListView.astro';
import NotFoundView from './NotFoundView.astro';
import PageView from './PageView.astro';
import PostView from './PostView.astro';

export const templates = {
  page: PageView,
  blogList: BlogListView,
  post: PostView,
  notFound: NotFoundView,
};
export type Templates = typeof templates;
