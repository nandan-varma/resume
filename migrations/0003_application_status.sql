ALTER TABLE `application` ADD `status` text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE `application` ADD `status_at` integer DEFAULT 0 NOT NULL;