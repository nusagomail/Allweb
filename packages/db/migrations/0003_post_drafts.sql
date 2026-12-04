-- Diedit manual (ADR 0016): drizzle-kit menyalin kolom post_id yang belum ada di tabel lama,
-- dan PRAGMA foreign_keys tidak berlaku di D1 (tidak ada tabel yang merujuk preview_tokens).
CREATE TABLE `post_drafts` (
	`post_id` text NOT NULL,
	`site_id` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`excerpt` text,
	`content` text DEFAULT '{"type":"doc","content":[]}' NOT NULL,
	`seo_title` text,
	`seo_description` text,
	`faq` text DEFAULT '[]' NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`post_id`, `locale`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`,`site_id`) REFERENCES `posts`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "post_drafts_locale" CHECK("post_drafts"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE INDEX `post_drafts_site_idx` ON `post_drafts` (`site_id`);--> statement-breakpoint
CREATE TABLE `__new_preview_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`page_id` text,
	`post_id` text,
	`locale` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`page_id`,`site_id`) REFERENCES `pages`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`,`site_id`) REFERENCES `posts`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "preview_tokens_locale" CHECK("locale" IN ('id', 'en')),
	CONSTRAINT "preview_tokens_target" CHECK(("page_id" IS NULL) <> ("post_id" IS NULL))
);
--> statement-breakpoint
INSERT INTO `__new_preview_tokens`("token_hash", "site_id", "page_id", "post_id", "locale", "expires_at", "created_at") SELECT "token_hash", "site_id", "page_id", NULL, "locale", "expires_at", "created_at" FROM `preview_tokens`;--> statement-breakpoint
DROP TABLE `preview_tokens`;--> statement-breakpoint
ALTER TABLE `__new_preview_tokens` RENAME TO `preview_tokens`;--> statement-breakpoint
CREATE INDEX `preview_tokens_site_expires_idx` ON `preview_tokens` (`site_id`,`expires_at`);