CREATE TABLE `bootstrap` (
	`id` integer PRIMARY KEY NOT NULL,
	`token_hash` text,
	`expires_at` integer,
	`completed` integer DEFAULT false NOT NULL,
	CONSTRAINT "bootstrap_singleton" CHECK("bootstrap"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`hash` text PRIMARY KEY NOT NULL,
	`admin_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `administrators`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_expiry` ON `sessions` (`expires_at`);
--> statement-breakpoint
INSERT INTO bootstrap (id, completed) SELECT 1, 1 FROM administrators WHERE id = 1;
