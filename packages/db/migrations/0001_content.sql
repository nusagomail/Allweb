CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`site_id` text,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`diff` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_log_site_created_idx` ON `audit_log` (`site_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `authors` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`name` text NOT NULL,
	`bio` text DEFAULT '{}' NOT NULL,
	`avatar_media_id` text,
	`links` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`avatar_media_id`,`site_id`) REFERENCES `media`(`id`,`site_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `authors_id_site` ON `authors` (`id`,`site_id`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "categories_slug_format" CHECK("categories"."slug" <> '' AND "categories"."slug" NOT GLOB '*[^a-z0-9-]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_id_site` ON `categories` (`id`,`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_site_slug` ON `categories` (`site_id`,`slug`);--> statement-breakpoint
CREATE TABLE `contact_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`message` text NOT NULL,
	`meta` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "contact_messages_status" CHECK("contact_messages"."status" IN ('new', 'read', 'archived'))
);
--> statement-breakpoint
CREATE INDEX `contact_messages_site_status_idx` ON `contact_messages` (`site_id`,`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`r2_key` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`width` integer,
	`height` integer,
	`alt` text DEFAULT '{}' NOT NULL,
	`folder` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "media_size_positive" CHECK("media"."size" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_r2_key_unique` ON `media` (`r2_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `media_id_site` ON `media` (`id`,`site_id`);--> statement-breakpoint
CREATE INDEX `media_site_folder_idx` ON `media` (`site_id`,`folder`);--> statement-breakpoint
CREATE TABLE `navigation` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`locale` text NOT NULL,
	`location` text NOT NULL,
	`items` text DEFAULT '[]' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "navigation_locale" CHECK("navigation"."locale" IN ('id', 'en')),
	CONSTRAINT "navigation_location" CHECK("navigation"."location" IN ('header', 'footer'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `navigation_site_locale_location` ON `navigation` (`site_id`,`locale`,`location`);--> statement-breakpoint
CREATE TABLE `page_translations` (
	`page_id` text NOT NULL,
	`site_id` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`blocks` text DEFAULT '[]' NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`og_image_id` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`page_id`, `locale`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`page_id`,`site_id`) REFERENCES `pages`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`og_image_id`,`site_id`) REFERENCES `media`(`id`,`site_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "page_translations_locale" CHECK("page_translations"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE INDEX `page_translations_site_idx` ON `page_translations` (`site_id`);--> statement-breakpoint
CREATE TABLE `pages` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`slug` text NOT NULL,
	`template` text DEFAULT 'default' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "pages_slug_format" CHECK("pages"."slug" <> '' AND "pages"."slug" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "pages_status" CHECK("pages"."status" IN ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pages_id_site` ON `pages` (`id`,`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `pages_site_slug` ON `pages` (`site_id`,`slug`);--> statement-breakpoint
CREATE TABLE `post_categories` (
	`post_id` text NOT NULL,
	`category_id` text NOT NULL,
	`site_id` text NOT NULL,
	PRIMARY KEY(`post_id`, `category_id`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`,`site_id`) REFERENCES `posts`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`,`site_id`) REFERENCES `categories`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `post_categories_category_idx` ON `post_categories` (`category_id`);--> statement-breakpoint
CREATE TABLE `post_tags` (
	`post_id` text NOT NULL,
	`tag_id` text NOT NULL,
	`site_id` text NOT NULL,
	PRIMARY KEY(`post_id`, `tag_id`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`,`site_id`) REFERENCES `posts`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`,`site_id`) REFERENCES `tags`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `post_tags_tag_idx` ON `post_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `post_translations` (
	`post_id` text NOT NULL,
	`site_id` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`excerpt` text,
	`content` text DEFAULT '{"type":"doc","content":[]}' NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`faq` text DEFAULT '[]' NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`post_id`, `locale`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`,`site_id`) REFERENCES `posts`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "post_translations_locale" CHECK("post_translations"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE INDEX `post_translations_site_idx` ON `post_translations` (`site_id`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`slug` text NOT NULL,
	`author_id` text,
	`cover_media_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`,`site_id`) REFERENCES `authors`(`id`,`site_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cover_media_id`,`site_id`) REFERENCES `media`(`id`,`site_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "posts_slug_format" CHECK("posts"."slug" <> '' AND "posts"."slug" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "posts_status" CHECK("posts"."status" IN ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `posts_id_site` ON `posts` (`id`,`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_site_slug` ON `posts` (`site_id`,`slug`);--> statement-breakpoint
CREATE INDEX `posts_site_status_published_idx` ON `posts` (`site_id`,`status`,`published_at`);--> statement-breakpoint
CREATE TABLE `redirects` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`from_path` text NOT NULL,
	`to_path` text NOT NULL,
	`code` integer DEFAULT 301 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "redirects_code" CHECK("redirects"."code" IN (301, 302)),
	CONSTRAINT "redirects_from_path" CHECK(substr("redirects"."from_path", 1, 1) = '/'),
	CONSTRAINT "redirects_not_self" CHECK("redirects"."from_path" <> "redirects"."to_path")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `redirects_site_from` ON `redirects` (`site_id`,`from_path`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "tags_slug_format" CHECK("tags"."slug" <> '' AND "tags"."slug" NOT GLOB '*[^a-z0-9-]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_id_site` ON `tags` (`id`,`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tags_site_slug` ON `tags` (`site_id`,`slug`);