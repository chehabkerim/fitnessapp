CREATE TABLE `body_weights` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`weight_kg` real NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "body_weights_positive_ck" CHECK("body_weights"."weight_kg" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `body_weights_date_unique` ON `body_weights` (`date`);