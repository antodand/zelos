CREATE TABLE `mutation_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `mutation_receipts_expiry` ON `mutation_receipts` (`expires_at`);