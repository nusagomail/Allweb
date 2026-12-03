CREATE TABLE `domains` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`hostname` text NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "domains_hostname_lowercase" CHECK("domains"."hostname" = lower("domains"."hostname"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `domains_hostname_unique` ON `domains` (`hostname`);--> statement-breakpoint
CREATE INDEX `domains_site_id_idx` ON `domains` (`site_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `domains_one_primary_per_site` ON `domains` (`site_id`) WHERE "domains"."is_primary" = 1;--> statement-breakpoint
CREATE TABLE `sites` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`theme_slug` text DEFAULT '_base' NOT NULL,
	`default_locale` text DEFAULT 'id' NOT NULL,
	`enabled_locales` text DEFAULT '["id","en"]' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`settings` text DEFAULT '{}' NOT NULL,
	`modules` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT "sites_slug_format" CHECK("sites"."slug" <> '' AND "sites"."slug" NOT GLOB '*[^a-z0-9-]*')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sites_slug_unique` ON `sites` (`slug`);