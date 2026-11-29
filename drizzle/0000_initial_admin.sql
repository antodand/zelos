CREATE TABLE `administrators` (
	`id` integer PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	CONSTRAINT "administrators_singleton" CHECK("administrators"."id" = 1)
);
