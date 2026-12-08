CREATE TABLE `schedule_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`schedule_id` integer NOT NULL,
	`weekday` integer NOT NULL,
	`template_id` integer,
	`template_name` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`schedule_id`) REFERENCES `schedules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`template_id`) REFERENCES `templates`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "schedule_items_weekday_ck" CHECK("schedule_items"."weekday" between 1 and 7)
);
--> statement-breakpoint
CREATE INDEX `schedule_items_schedule_idx` ON `schedule_items` (`schedule_id`,`weekday`,`position`);--> statement-breakpoint
CREATE TABLE `schedules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`effective_from` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `schedules_effective_from_unique` ON `schedules` (`effective_from`);