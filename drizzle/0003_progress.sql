ALTER TABLE `exercises` ADD `direction` text DEFAULT 'higher' NOT NULL;--> statement-breakpoint
ALTER TABLE `workout_exercises` ADD `logged_pr` integer;--> statement-breakpoint
ALTER TABLE `workout_exercises` ADD `logged_done` integer;--> statement-breakpoint
ALTER TABLE `workouts` ADD `planned_exercises` integer;--> statement-breakpoint
ALTER TABLE `workouts` ADD `import_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `workouts_import_key_uq` ON `workouts` (`import_key`);