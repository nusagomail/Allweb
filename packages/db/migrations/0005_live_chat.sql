CREATE TABLE `chat_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`visitor_name` text,
	`visitor_email` text,
	`locale` text NOT NULL,
	`page_path` text DEFAULT '/' NOT NULL,
	`origin` text DEFAULT 'widget' NOT NULL,
	`token_hash` text NOT NULL,
	`message_count` integer DEFAULT 0 NOT NULL,
	`last_message_at` integer NOT NULL,
	`last_preview` text DEFAULT '' NOT NULL,
	`last_sender` text DEFAULT 'visitor' NOT NULL,
	`visitor_last_at` integer,
	`agent_read_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chat_conversations_status" CHECK("chat_conversations"."status" IN ('open', 'closed')),
	CONSTRAINT "chat_conversations_origin" CHECK("chat_conversations"."origin" IN ('widget', 'bot')),
	CONSTRAINT "chat_conversations_last_sender" CHECK("chat_conversations"."last_sender" IN ('visitor', 'agent', 'bot', 'system')),
	CONSTRAINT "chat_conversations_locale" CHECK("chat_conversations"."locale" IN ('id', 'en'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chat_conversations_id_site` ON `chat_conversations` (`id`,`site_id`);--> statement-breakpoint
CREATE INDEX `chat_conversations_site_status_idx` ON `chat_conversations` (`site_id`,`status`,`last_message_at`);--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`conversation_id` text NOT NULL,
	`sender` text NOT NULL,
	`body` text NOT NULL,
	`agent` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`conversation_id`,`site_id`) REFERENCES `chat_conversations`(`id`,`site_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "chat_messages_sender" CHECK("chat_messages"."sender" IN ('visitor', 'agent', 'bot', 'system'))
);
--> statement-breakpoint
CREATE INDEX `chat_messages_site_conversation_idx` ON `chat_messages` (`site_id`,`conversation_id`,`created_at`);