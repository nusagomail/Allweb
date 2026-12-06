CREATE TABLE `product_media` (
	`product_id` text NOT NULL,
	`site_id` text NOT NULL,
	`media_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`product_id`, `media_id`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`,`site_id`) REFERENCES `products`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`media_id`,`site_id`) REFERENCES `media`(`id`,`site_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `product_media_site_media_idx` ON `product_media` (`site_id`,`media_id`);--> statement-breakpoint
CREATE TABLE `product_translations` (
	`product_id` text NOT NULL,
	`site_id` text NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`summary` text,
	`description` text DEFAULT '{"type":"doc","content":[]}' NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`product_id`, `locale`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`,`site_id`) REFERENCES `products`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "product_translations_locale" CHECK("product_translations"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE INDEX `product_translations_site_idx` ON `product_translations` (`site_id`);--> statement-breakpoint
CREATE TABLE `product_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`product_id` text NOT NULL,
	`name` text DEFAULT '{}' NOT NULL,
	`sku` text,
	`price` integer NOT NULL,
	`compare_at_price` integer,
	`stock` integer,
	`active` integer DEFAULT true NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`,`site_id`) REFERENCES `products`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "product_variants_price" CHECK("product_variants"."price" >= 0),
	CONSTRAINT "product_variants_compare_at" CHECK("product_variants"."compare_at_price" IS NULL OR "product_variants"."compare_at_price" > "product_variants"."price"),
	CONSTRAINT "product_variants_stock" CHECK("product_variants"."stock" IS NULL OR "product_variants"."stock" >= 0),
	CONSTRAINT "product_variants_sku" CHECK("product_variants"."sku" IS NULL OR length("product_variants"."sku") BETWEEN 1 AND 64)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_variants_id_site` ON `product_variants` (`id`,`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `product_variants_site_sku` ON `product_variants` (`site_id`,`sku`) WHERE "product_variants"."sku" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `product_variants_product_idx` ON `product_variants` (`site_id`,`product_id`,`position`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`slug` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`published_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "products_slug_format" CHECK("products"."slug" <> '' AND "products"."slug" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "products_status" CHECK("products"."status" IN ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_id_site` ON `products` (`id`,`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `products_site_slug` ON `products` (`site_id`,`slug`);--> statement-breakpoint
CREATE INDEX `products_site_status_position_idx` ON `products` (`site_id`,`status`,`position`);