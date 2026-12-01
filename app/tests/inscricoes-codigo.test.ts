import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "../src/db/schema";
import {
  CodigoCertificadoIndisponivelError,
  criarInscricao,
  MAX_TENTATIVAS_CODIGO_CERTIFICADO,
} from "../src/lib/inscricoes";

const estadoCodigo = vi.hoisted(() => ({
  gerar: vi.fn(),
}));

vi.mock("../src/lib/codigos-certificado", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../src/lib/codigos-certificado")>();
  return {
    ...actual,
    gerarCodigoCertificado: estadoCodigo.gerar,
  };
});

function criarBanco(caminho: string) {
  const client = createClient({ url: `file:${caminho}` });
  return { client, db: drizzle(client, { schema }) };
}

const pastaMigrations = fileURLToPath(
  new URL("../src/db/migrations", import.meta.url),
);

const CODIGO_EXISTENTE = `CERT-${"0".repeat(32)}`;
const CODIGO_NOVO = `CERT-${"1".repeat(32)}`;

let diretorio: string;
let banco: ReturnType<typeof criarBanco>;

async function criarEvento(nome = "Evento de colisão") {
  const [evento] = await banco.db
    .insert(schema.eventos)
    .values({
      nome,
      dataInicio: "2026-11-23",
      dataFim: "2026-11-27",
      cargaHoraria: 20,
      publicado: true,
    })
    .returning();

  return evento;
}

beforeAll(async () => {
  diretorio = mkdtempSync(join(tmpdir(), "semana-academica-codigos-"));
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
  estadoCodigo.gerar.mockReset();
  estadoCodigo.gerar.mockReturnValue(CODIGO_NOVO);
});

describe("colisão de código de certificado", () => {
  it("gera outro código e preserva a associação da inscrição existente", async () => {
    const evento = await criarEvento();
    const [existente] = await banco.db
      .insert(schema.inscricoes)
      .values({
        eventoId: evento.id,
        nome: "Ana Souza",
        email: "ana@example.com",
        codigoCertificado: CODIGO_EXISTENTE,
      })
      .returning();

    estadoCodigo.gerar
      .mockReturnValueOnce(CODIGO_EXISTENTE)
      .mockReturnValueOnce(CODIGO_NOVO);

    const nova = await criarInscricao(banco.db, evento.id, {
      nome: "Bia Lima",
      email: "bia@example.com",
      instituicao: null,
    });

    expect(estadoCodigo.gerar).toHaveBeenCalledTimes(2);
    expect(nova.codigoCertificado).toBe(CODIGO_NOVO);

    const registros = await banco.db.select().from(schema.inscricoes);
    expect(registros).toHaveLength(2);

    const existenteRelida = registros.find(
      (registro) => registro.id === existente.id,
    );
    expect(existenteRelida).toMatchObject({
      email: "ana@example.com",
      codigoCertificado: CODIGO_EXISTENTE,
    });

    const novaRelida = registros.find((registro) => registro.id === nova.id);
    expect(novaRelida).toMatchObject({
      email: "bia@example.com",
      codigoCertificado: CODIGO_NOVO,
    });
  });

  it("falha de forma controlada após esgotar as tentativas", async () => {
    const evento = await criarEvento();
    await banco.db.insert(schema.inscricoes).values({
      eventoId: evento.id,
      nome: "Ana Souza",
      email: "ana@example.com",
      codigoCertificado: CODIGO_EXISTENTE,
    });

    estadoCodigo.gerar.mockReturnValue(CODIGO_EXISTENTE);

    await expect(
      criarInscricao(banco.db, evento.id, {
        nome: "Bia Lima",
        email: "bia@example.com",
        instituicao: null,
      }),
    ).rejects.toBeInstanceOf(CodigoCertificadoIndisponivelError);

    expect(estadoCodigo.gerar).toHaveBeenCalledTimes(
      MAX_TENTATIVAS_CODIGO_CERTIFICADO,
    );

    const registros = await banco.db.select().from(schema.inscricoes);
    expect(registros).toHaveLength(1);
    expect(registros[0]).toMatchObject({
      email: "ana@example.com",
      codigoCertificado: CODIGO_EXISTENTE,
    });
  });
});
