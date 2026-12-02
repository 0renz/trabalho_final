import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import {
  buscarDadosCertificado,
  type DadosCertificado,
} from "../src/lib/certificados";
import {
  gerarCertificadoPdf,
  montarConteudoCertificado,
} from "../src/lib/certificado-pdf";
import { definirPresenca } from "../src/lib/inscricoes";

function criarBanco(caminho: string) {
  const client = createClient({ url: `file:${caminho}` });
  return { client, db: drizzle(client, { schema }) };
}

const pastaMigrations = fileURLToPath(
  new URL("../src/db/migrations", import.meta.url),
);

let diretorio: string;
let banco: ReturnType<typeof criarBanco>;

async function criarEvento(nome = "Semana Acadêmica de Computação") {
  const [evento] = await banco.db
    .insert(schema.eventos)
    .values({
      nome,
      dataInicio: "2026-11-23",
      dataFim: "2026-11-27",
      cargaHoraria: 20,
      local: "Auditório Araucária",
      responsavelNome: "Coordenação do Curso",
      descricao: "Palestras e oficinas sobre tecnologia.",
      publicado: true,
    })
    .returning();

  return evento;
}

async function inserirInscricao(
  eventoId: number,
  nome: string,
  email: string,
  codigoCertificado: string | null = `CERT-${"A".repeat(32)}`,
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

const DADOS_CERTIFICADO: DadosCertificado = {
  eventoId: 1,
  eventoNome: "Semana de Ação e Inovação",
  dataInicio: "2026-11-23",
  dataFim: "2026-11-27",
  cargaHoraria: 20,
  local: "Auditório Araucária",
  responsavelNome: "Coordenação do Curso",
  inscricaoId: 10,
  participanteNome: "Ana Gonçalves",
  instituicao: "IFSul",
  presente: true,
  presenteEm: "2026-12-01T15:30:00.000Z",
  codigoCertificado: `CERT-${"A".repeat(32)}`,
};

beforeAll(async () => {
  diretorio = mkdtempSync(join(tmpdir(), "semana-academica-certificados-"));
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

describe("dados para geração de certificado", () => {
  it("busca evento e inscrição pelo par de identificadores", async () => {
    const evento = await criarEvento("Semana de Ação e Inovação");
    const inscricao = await inserirInscricao(
      evento.id,
      "Ana Gonçalves",
      "ana@example.com",
    );
    const presencaEm = "2026-12-01T15:30:00.000Z";

    await definirPresenca(
      banco.db,
      evento.id,
      inscricao.id,
      true,
      new Date(presencaEm),
    );

    const dados = await buscarDadosCertificado(
      banco.db,
      evento.id,
      inscricao.id,
    );

    expect(dados).toMatchObject({
      eventoId: evento.id,
      eventoNome: "Semana de Ação e Inovação",
      dataInicio: "2026-11-23",
      dataFim: "2026-11-27",
      cargaHoraria: 20,
      local: "Auditório Araucária",
      responsavelNome: "Coordenação do Curso",
      inscricaoId: inscricao.id,
      participanteNome: "Ana Gonçalves",
      instituicao: "IFSul",
      presente: true,
      presenteEm: presencaEm,
      codigoCertificado: `CERT-${"A".repeat(32)}`,
    });
    expect(dados).not.toHaveProperty("email");
  });

  it("não retorna inscrição de outro evento", async () => {
    const evento = await criarEvento("Evento correto");
    const outroEvento = await criarEvento("Outro evento");
    const inscricao = await inserirInscricao(
      outroEvento.id,
      "Bia Lima",
      "bia@example.com",
    );

    await expect(
      buscarDadosCertificado(banco.db, evento.id, inscricao.id),
    ).resolves.toBeUndefined();
  });

  it("não retorna dados para evento ou inscrição inexistente", async () => {
    const evento = await criarEvento("Evento sem inscrição");
    const inscricao = await inserirInscricao(
      evento.id,
      "Carlos Dias",
      "carlos@example.com",
    );

    await expect(
      buscarDadosCertificado(banco.db, 9999, inscricao.id),
    ).resolves.toBeUndefined();
    await expect(
      buscarDadosCertificado(banco.db, evento.id, 9999),
    ).resolves.toBeUndefined();
  });

  it("preserva o código nulo de inscrições históricas", async () => {
    const evento = await criarEvento("Evento com inscrição histórica");
    const inscricao = await inserirInscricao(
      evento.id,
      "Diego Alves",
      "diego@example.com",
      null,
    );

    const dados = await buscarDadosCertificado(
      banco.db,
      evento.id,
      inscricao.id,
    );

    expect(dados?.codigoCertificado).toBeNull();
  });

  it("não altera os dados da inscrição", async () => {
    const evento = await criarEvento("Evento somente leitura");
    const inscricao = await inserirInscricao(
      evento.id,
      "Elisa Martins",
      "elisa@example.com",
    );

    const dados = await buscarDadosCertificado(
      banco.db,
      evento.id,
      inscricao.id,
    );

    expect(dados).toBeDefined();

    const [relida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(relida).toEqual(inscricao);
  });
});

describe("geração do PDF do certificado", () => {
  it("preserva acentos e monta o conteúdo com os dados armazenados", () => {
    const conteudo = montarConteudoCertificado(DADOS_CERTIFICADO);

    expect(conteudo).toEqual({
      nomeParticipante: "Ana Gonçalves",
      instituicao: "IFSul",
      nomeEvento: "Semana de Ação e Inovação",
      periodo: "23/11/2026 a 27/11/2026",
      cargaHoraria: "20 horas",
      local: "Auditório Araucária",
      responsavel: "Coordenação do Curso",
      presenca: "01/12/2026, 15:30",
      codigo: `CERT-${"A".repeat(32)}`,
    });
    expect(conteudo).not.toHaveProperty("email");
  });

  it("gera um PDF válido com acentos no nome e no local", async () => {
    const bytes = await gerarCertificadoPdf({
      ...DADOS_CERTIFICADO,
      participanteNome: "Ana Gonçalves da Conceição",
      local: "Auditório Araucária — Bloco A",
    });

    expect(Array.from(bytes.slice(0, 5))).toEqual([37, 80, 68, 70, 45]);

    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);

    const [pagina] = pdf.getPages();
    expect(pagina.getWidth()).toBe(842);
    expect(pagina.getHeight()).toBe(595);
  });

  it("não falha com caracteres não suportados pela fonte padrão", async () => {
    const bytes = await gerarCertificadoPdf({
      ...DADOS_CERTIFICADO,
      participanteNome: "Ana Gonçalves 🌎",
    });

    await expect(PDFDocument.load(bytes)).resolves.toBeDefined();
  });

  it("recusa dados sem presença ou sem código", async () => {
    await expect(
      gerarCertificadoPdf({ ...DADOS_CERTIFICADO, presente: false }),
    ).rejects.toThrow("A presença do participante não está registrada.");

    await expect(
      gerarCertificadoPdf({
        ...DADOS_CERTIFICADO,
        codigoCertificado: null,
      }),
    ).rejects.toThrow("O código do certificado não está disponível.");
  });
});
