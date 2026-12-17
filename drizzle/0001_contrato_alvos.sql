-- Contrato passa a guardar alvos de app e de conteúdo, e ganha effective_at.
-- Isentos saíram do v1. A tabela estava vazia (o contrato ainda não tinha tela),
-- então é recriada em vez de migrar dados.
DROP TABLE `contract`;--> statement-breakpoint
CREATE TABLE `contract` (
	`id` text PRIMARY KEY NOT NULL,
	`apps_json` text NOT NULL,
	`content_json` text NOT NULL,
	`effective_at` integer NOT NULL,
	`locked_until` integer NOT NULL,
	`created_at` integer NOT NULL
);
