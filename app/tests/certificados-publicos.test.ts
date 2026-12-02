import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import { buscarCertificadoPublicoPorCodigo } from "../src/lib/certificados";
import { definirPresenca } from "../src/lib/inscricoes";

function criarBanco(caminho: string) {
  const client = createClient({ url: `file:${caminho}` });
  return { client, db: drizzle(client, { schema }) };
}

const pastaMigrations = fileURLToPath(
  new URL("../src/db/migrations", import.meta.url),
);

const CODIGO = `CERT-${"A".repeat(32)}`;
const PRESENCA_EM = "2026-12-01T15:30:00.000Z";

let diretorio: string;
let banco: ReturnType<typeof criarBanco>;

async function criarEvento(publicado = false) {
  const [evento] = await banco.db
    .insert(schema.eventos)
    .values({
      nome: "Semana de Ação e Inovação",
      dataInicio: "2026-11-23",
      dataFim: "2026-11-27",
      cargaHoraria: 20,
      local: "Auditório Araucária",
      responsavelNome: "Coordenação do Curso",
      descricao: "Palestras e oficinas sobre tecnologia.",
      publicado,
    })
    .returning();

  return evento;
}

async function inserirInscricao(
  eventoId: number,
  nome: string,
  email: string,
  codigoCertificado: string | null = CODIGO,
) {
  const [inscricao] = await banco.db
    .insert(schema.inscricoes)
    .values({
      eventoId,
      nome,
      email,
      instituicao: "IFSul",
      codigoCertificado,
    })
    .returning();

  return inscricao;
}

async function marcarPresenca(eventoId: number, inscricaoId: number) {
  await definirPresenca(
    banco.db,
    eventoId,
    inscricaoId,
    true,
    new Date(PRESENCA_EM),
  );
}

beforeAll(async () => {
  diretorio = mkdtempSync(
    join(tmpdir(), "semana-academica-certificados-publicos-"),
  );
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

describe("consulta pública de certificado", () => {
  it("retorna somente os dados públicos de certificado com presença", async () => {
    const evento = await criarEvento();
    const inscricao = await inserirInscricao(
      evento.id,
      "Ana Gonçalves",
      "ana@example.com",
    );

    await marcarPresenca(evento.id, inscricao.id);

    const certificado = await buscarCertificadoPublicoPorCodigo(
      banco.db,
      CODIGO,
    );

    expect(certificado).toEqual({
      participanteNome: "Ana Gonçalves",
      eventoNome: "Semana de Ação e Inovação",
      dataInicio: "2026-11-23",
      dataFim: "2026-11-27",
      cargaHoraria: 20,
      codigoCertificado: CODIGO,
    });
    expect(certificado).not.toHaveProperty("email");
    expect(certificado).not.toHaveProperty("instituicao");
    expect(certificado).not.toHaveProperty("inscricaoId");
    expect(certificado).not.toHaveProperty("eventoId");
  });

  it("consulta evento não publicado quando o certificado é válido", async () => {
    const evento = await criarEvento(false);
    const inscricao = await inserirInscricao(
      evento.id,
      "Bia Lima",
      "bia@example.com",
    );

    await marcarPresenca(evento.id, inscricao.id);

    const certificado = await buscarCertificadoPublicoPorCodigo(
      banco.db,
      CODIGO,
    );

    expect(certificado?.eventoNome).toBe("Semana de Ação e Inovação");
  });

  it("normaliza espaços e minúsculas antes da comparação", async () => {
    const evento = await criarEvento();
    const inscricao = await inserirInscricao(
      evento.id,
      "Carlos Dias",
      "carlos@example.com",
    );

    await marcarPresenca(evento.id, inscricao.id);

    const certificado = await buscarCertificadoPublicoPorCodigo(
      banco.db,
      `  ${CODIGO.toLowerCase()}  `,
    );

    expect(certificado?.codigoCertificado).toBe(CODIGO);
  });

  it("retorna undefined para código inexistente ou parcial", async () => {
    const evento = await criarEvento();
    const inscricao = await inserirInscricao(
      evento.id,
      "Diego Alves",
      "diego@example.com",
    );

    await marcarPresenca(evento.id, inscricao.id);

    await expect(
      buscarCertificadoPublicoPorCodigo(banco.db, `CERT-${"B".repeat(32)}`),
    ).resolves.toBeUndefined();
    await expect(
      buscarCertificadoPublicoPorCodigo(banco.db, CODIGO.slice(0, 20)),
    ).resolves.toBeUndefined();
  });

  it("retorna undefined para código com formato inválido", async () => {
    await expect(
      buscarCertificadoPublicoPorCodigo(banco.db, ""),
    ).resolves.toBeUndefined();
    await expect(
      buscarCertificadoPublicoPorCodigo(banco.db, "CERT-123"),
    ).resolves.toBeUndefined();
  });

  it("retorna undefined para inscrição sem presença", async () => {
    const evento = await criarEvento();
    await inserirInscricao(evento.id, "Elisa Martins", "elisa@example.com");

    await expect(
      buscarCertificadoPublicoPorCodigo(banco.db, CODIGO),
    ).resolves.toBeUndefined();
  });

  it("retorna undefined para inscrição histórica sem código", async () => {
    const evento = await criarEvento();
    await inserirInscricao(
      evento.id,
      "Fábio Nunes",
      "fabio@example.com",
      null,
    );

    await expect(
      buscarCertificadoPublicoPorCodigo(banco.db, CODIGO),
    ).resolves.toBeUndefined();
  });

  it("não altera os dados da inscrição", async () => {
    const evento = await criarEvento();
    const inscricao = await inserirInscricao(
      evento.id,
      "Gabriela Rocha",
      "gabriela@example.com",
    );

    await marcarPresenca(evento.id, inscricao.id);

    const [antes] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    await buscarCertificadoPublicoPorCodigo(banco.db, CODIGO);

    const [depois] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(depois).toEqual(antes);
  });
});
