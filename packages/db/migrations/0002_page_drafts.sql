CREATE TABLE `page_drafts` (
	`page_id` text NOT NULL,
	`site_id` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`blocks` text DEFAULT '[]' NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`updated_by` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`page_id`, `locale`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`page_id`,`site_id`) REFERENCES `pages`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "page_drafts_locale" CHECK("page_drafts"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE INDEX `page_drafts_site_idx` ON `page_drafts` (`site_id`);--> statement-breakpoint
CREATE TABLE `preview_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`page_id` text NOT NULL,
	`locale` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`page_id`,`site_id`) REFERENCES `pages`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "preview_tokens_locale" CHECK("preview_tokens"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE INDEX `preview_tokens_site_expires_idx` ON `preview_tokens` (`site_id`,`expires_at`);