ALTER TABLE `daily_entries` ADD `unit` text;
--> statement-breakpoint
UPDATE daily_entries SET unit = (SELECT unit FROM activities WHERE activities.id = daily_entries.activity);
