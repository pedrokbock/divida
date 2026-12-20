CREATE TABLE `app_categories` (
	`package` text PRIMARY KEY NOT NULL,
	`android_category` integer,
	`manual_category` text
);
--> statement-breakpoint
ALTER TABLE `contract` ADD `category_rules_json` text;