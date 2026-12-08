CREATE TABLE `food_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`meal` text NOT NULL,
	`position` integer NOT NULL,
	`food_id` integer,
	`name` text NOT NULL,
	`brand` text,
	`amount` real NOT NULL,
	`unit` text NOT NULL,
	`kcal` real NOT NULL,
	`protein` real,
	`carbs` real,
	`fat` real,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `food_entries_date_idx` ON `food_entries` (`date`,`meal`,`position`);--> statement-breakpoint
CREATE INDEX `food_entries_food_idx` ON `food_entries` (`food_id`);--> statement-breakpoint
CREATE TABLE `foods` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`barcode` text,
	`name` text NOT NULL,
	`brand` text,
	`basis` text DEFAULT 'per100' NOT NULL,
	`measure` text DEFAULT 'g' NOT NULL,
	`serving_size` real,
	`serving_label` text,
	`kcal` real NOT NULL,
	`protein` real,
	`carbs` real,
	`fat` real,
	`is_favourite` integer DEFAULT false NOT NULL,
	`last_used_at` integer,
	`use_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `foods_barcode_uq` ON `foods` (`barcode`);--> statement-breakpoint
CREATE INDEX `foods_last_used_idx` ON `foods` (`last_used_at`);