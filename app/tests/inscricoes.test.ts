import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import { criarInscricao, inscricaoSchema } from "../src/lib/inscricoes";

function criarBanco(caminho: string) {
  const client = createClient({ url: `file:${caminho}` });
  return { client, db: drizzle(client, { schema }) };
}

const pastaMigrations = fileURLToPath(
  new URL("../src/db/migrations", import.meta.url),
);

const migrationInicial = fileURLToPath(
  new URL("../src/db/migrations/0000_icy_scarlet_witch.sql", import.meta.url),
);

const migrationCodigoNulo = fileURLToPath(
  new URL("../src/db/migrations/0001_omniscient_mysterio.sql", import.meta.url),
);

async function aplicarSql(
  client: ReturnType<typeof createClient>,
  caminho: string,
): Promise<void> {
  const sql = readFileSync(caminho, "utf8");

  for (const statement of sql
    .split("--> statement-breakpoint")
    .map((parte) => parte.trim())
    .filter(Boolean)) {
    await client.execute(statement);
  }
}

const DADOS_VALIDOS = {
  nome: "Ana Souza",
  email: "ana@example.com",
  instituicao: "IFSul",
};

let diretorio: string;
let banco: ReturnType<typeof criarBanco>;

async function criarEvento(nome = "Semana de Tecnologia") {
  const [evento] = await banco.db
    .insert(schema.eventos)
    .values({
      nome,
      dataInicio: "2026-11-23",
      dataFim: "2026-11-27",
      cargaHoraria: 20,
      local: "Auditório principal",
      responsavelNome: "Coordenação do curso",
      descricao: "Palestras e oficinas sobre tecnologia.",
      publicado: true,
    })
    .returning();

  return evento;
}

beforeAll(async () => {
  diretorio = mkdtempSync(join(tmpdir(), "semana-academica-inscricoes-"));
  banco = criarBanco(join(diretorio, "teste.db"));

  await migrate(banco.db, { migrationsFolder: pastaMigrations });
});

afterAll(() => {
  banco.client.close();
  rmSync(diretorio, { recursive: true, force: true });
});

beforeEach(async () => {
  await banco.db.delete(schema.inscricoes);
  await banco.db.delete(schema.eventos);
});

describe("validação de inscrições", () => {
  it("aceita dados válidos e normaliza os textos", () => {
    const resultado = inscricaoSchema.safeParse({
      nome: "  Ana Souza  ",
      email: "  ana@example.com  ",
      instituicao: "  IFSul  ",
    });

    expect(resultado.success).toBe(true);

    if (resultado.success) {
      expect(resultado.data).toEqual(DADOS_VALIDOS);
    }
  });

  it("aceita instituição ausente ou vazia", () => {
    for (const instituicao of [undefined, "", "   "]) {
      const resultado = inscricaoSchema.safeParse({
        nome: DADOS_VALIDOS.nome,
        email: DADOS_VALIDOS.email,
        instituicao,
      });

      expect(resultado.success).toBe(true);

      if (resultado.success) {
        expect(resultado.data.instituicao).toBeNull();
      }
    }
  });

  it("rejeita nome e e-mail ausentes", () => {
    const resultado = inscricaoSchema.safeParse({});

    expect(resultado.success).toBe(false);

    if (!resultado.success) {
      const erros = resultado.error.flatten().fieldErrors;
      expect(erros.nome).toBeDefined();
      expect(erros.email).toBeDefined();
    }
  });

  it("rejeita campos obrigatórios apenas com espaços", () => {
    const resultado = inscricaoSchema.safeParse({
      nome: "   ",
      email: "   ",
    });

    expect(resultado.success).toBe(false);

    if (!resultado.success) {
      const erros = resultado.error.flatten().fieldErrors;
      expect(erros.nome).toBeDefined();
      expect(erros.email).toBeDefined();
    }
  });

  it("rejeita e-mail inválido", () => {
    for (const email of ["ana", "ana@", "ana@example", "@example.com"]) {
      const resultado = inscricaoSchema.safeParse({
        ...DADOS_VALIDOS,
        email,
      });

      expect(resultado.success).toBe(false);
    }
  });
});

describe("persistência de inscrições", () => {
  it("cria inscrição publicada sem código de certificado", async () => {
    const evento = await criarEvento();

    const inscricao = await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);

    expect(inscricao).toMatchObject({
      eventoId: evento.id,
      ...DADOS_VALIDOS,
      presente: false,
      presenteEm: null,
      codigoCertificado: null,
    });
    expect(inscricao.id).toBeGreaterThan(0);
    expect(inscricao.criadoEm).toBeTruthy();

    const [relida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(relida).toEqual(inscricao);
  });

  it("preserva inscrições existentes e permite código nulo na migration", async () => {
    const diretorioMigration = mkdtempSync(
      join(tmpdir(), "semana-academica-migration-"),
    );
    const client = createClient({
      url: `file:${join(diretorioMigration, "teste.db")}`,
    });

    try {
      await aplicarSql(client, migrationInicial);
      await client.execute({
        sql: "INSERT INTO eventos (nome, data_inicio, carga_horaria, publicado) VALUES (?, ?, ?, ?)",
        args: ["Evento existente", "2026-11-23", 20, 1],
      });
      await client.execute({
        sql: "INSERT INTO inscricoes (evento_id, nome, email, codigo_certificado) VALUES (?, ?, ?, ?)",
        args: [1, "Ana Souza", "ana@example.com", "certificado-ana"],
      });

      await aplicarSql(client, migrationCodigoNulo);

      const existentes = await client.execute(
        "SELECT evento_id, nome, email, codigo_certificado FROM inscricoes",
      );
      expect(existentes.rows).toEqual([
        {
          evento_id: 1,
          nome: "Ana Souza",
          email: "ana@example.com",
          codigo_certificado: "certificado-ana",
        },
      ]);

      await client.execute({
        sql: "INSERT INTO inscricoes (evento_id, nome, email) VALUES (?, ?, ?)",
        args: [1, "Bia Lima", "bia@example.com"],
      });

      const semCodigo = await client.execute(
        "SELECT codigo_certificado FROM inscricoes WHERE email = ?",
        ["bia@example.com"],
      );
      expect(semCodigo.rows[0]?.codigo_certificado).toBeNull();
    } finally {
      client.close();
      rmSync(diretorioMigration, { recursive: true, force: true });
    }
  });

  it("mantém o mesmo e-mail permitido em eventos diferentes", async () => {
    const primeiroEvento = await criarEvento("Primeiro evento");
    const segundoEvento = await criarEvento("Segundo evento");

    await criarInscricao(banco.db, primeiroEvento.id, DADOS_VALIDOS);
    await criarInscricao(banco.db, segundoEvento.id, DADOS_VALIDOS);

    const registros = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.email, DADOS_VALIDOS.email));

    expect(registros).toHaveLength(2);
  });
});
