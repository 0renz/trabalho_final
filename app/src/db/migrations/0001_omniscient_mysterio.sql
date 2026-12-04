ALTER TABLE `inscricoes` RENAME TO `inscricoes_old`;--> statement-breakpoint
CREATE TABLE `inscricoes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`evento_id` integer NOT NULL,
	`nome` text NOT NULL,
	`email` text NOT NULL,
	`instituicao` text,
	`presente` integer DEFAULT false NOT NULL,
	`presente_em` text,
	`codigo_certificado` text,
	`criado_em` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`evento_id`) REFERENCES `eventos`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "inscricoes_presente_em_check" CHECK(("inscricoes"."presente" = 0 AND "inscricoes"."presente_em" IS NULL) OR ("inscricoes"."presente" = 1 AND "inscricoes"."presente_em" IS NOT NULL))
);
--> statement-breakpoint
INSERT INTO `inscricoes` (`id`, `evento_id`, `nome`, `email`, `instituicao`, `presente`, `presente_em`, `codigo_certificado`, `criado_em`)
SELECT `id`, `evento_id`, `nome`, `email`, `instituicao`, `presente`, `presente_em`, `codigo_certificado`, `criado_em`
FROM `inscricoes_old`;
--> statement-breakpoint
DROP TABLE `inscricoes_old`;--> statement-breakpoint
CREATE UNIQUE INDEX `inscricoes_codigo_certificado_unique` ON `inscricoes` (`codigo_certificado`);--> statement-breakpoint
CREATE UNIQUE INDEX `ux_inscricoes_evento_email` ON `inscricoes` (`evento_id`,lower("email"));--> statement-breakpoint
CREATE INDEX `ix_inscricoes_evento` ON `inscricoes` (`evento_id`);
