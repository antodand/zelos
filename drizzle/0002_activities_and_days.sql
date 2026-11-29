CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`icon` text NOT NULL,
	`duration` integer NOT NULL,
	`quantity` integer NOT NULL,
	`unit` text NOT NULL,
	`position` integer NOT NULL,
	`archived` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `daily_entries` (
	`activity` integer NOT NULL,
	`day` text NOT NULL,
	`minutes` integer NOT NULL,
	`amount` real NOT NULL,
	`revision` text NOT NULL,
	PRIMARY KEY(`activity`, `day`),
	FOREIGN KEY (`activity`) REFERENCES `activities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `entries_day` ON `daily_entries` (`day`);--> statement-breakpoint
CREATE TABLE `activity_periods` (
	`id` integer PRIMARY KEY NOT NULL,
	`activity` integer NOT NULL,
	`start` text NOT NULL,
	`end` text,
	FOREIGN KEY (`activity`) REFERENCES `activities`(`id`) ON UPDATE no action ON DELETE cascade
);
