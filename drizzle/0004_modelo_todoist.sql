CREATE TABLE `labels` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT '#808080' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT '#808080' NOT NULL,
	`favorite` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sections` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `task_labels` (
	`task_id` text NOT NULL,
	`label_id` text NOT NULL,
	PRIMARY KEY(`task_id`, `label_id`)
);
--> statement-breakpoint
INSERT INTO `projects` (`id`, `name`, `color`, `favorite`, `sort_order`, `created_at`) VALUES ('inbox', 'Entrada', '#808080', 0, 0, CAST(strftime('%s', 'now') AS integer) * 1000);
--> statement-breakpoint
ALTER TABLE `tasks` ADD `planned_at` integer;--> statement-breakpoint
ALTER TABLE `tasks` ADD `project_id` text DEFAULT 'inbox' NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `section_id` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `parent_id` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `priority` integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE `tasks` ADD `recurrence_id` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `sort_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- due_at passa a aceitar NULL (tarefa sem data). O SQLite não altera NOT NULL com ALTER e
-- recriar a tabela exigiria soltar `tasks` com task_events apontando pra ela. Em vez disso:
-- coluna nova, copia, solta a velha e renomeia. O prazo antigo continua sendo o prazo, e a
-- data planejada das tarefas existentes nasce igual a ele (só data = a data vale como prazo).
ALTER TABLE `tasks` ADD `due_at_new` integer;--> statement-breakpoint
UPDATE `tasks` SET `due_at_new` = `due_at`, `planned_at` = `due_at`;--> statement-breakpoint
ALTER TABLE `tasks` DROP COLUMN `due_at`;--> statement-breakpoint
ALTER TABLE `tasks` RENAME COLUMN `due_at_new` TO `due_at`;
