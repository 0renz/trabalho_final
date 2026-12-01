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
import {
  atualizarEvento,
  buscarEvento,
  criarEvento,
  definirPublicacaoEvento,
  eventoSchema,
  listarEventos,
  listarEventosPublicados,
} from "../src/lib/eventos";

function criarBanco(caminho: string) {
  const client = createClient({ url: `file:${caminho}` });
  return { client, db: drizzle(client, { schema }) };
}

const pastaMigrations = fileURLToPath(
  new URL("../src/db/migrations", import.meta.url),
);

const DADOS_VALIDOS = {
  nome: "Semana de Tecnologia",
  descricao: "Palestras e oficinas sobre tecnologia.",
  dataInicio: "2026-11-23",
  dataFim: "2026-11-27",
  cargaHoraria: 20,
  local: "Auditório principal",
  responsavelNome: "Coordenação do curso",
};

let diretorio: string;
let banco: ReturnType<typeof criarBanco>;

beforeAll(async () => {
  diretorio = mkdtempSync(join(tmpdir(), "semana-academica-eventos-"));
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

describe("validação de eventos", () => {
  it("aceita dados válidos e normaliza textos e carga horária", () => {
    const resultado = eventoSchema.safeParse({
      ...DADOS_VALIDOS,
      nome: "  Semana de Tecnologia  ",
      cargaHoraria: "20",
    });

    expect(resultado.success).toBe(true);

    if (resultado.success) {
      expect(resultado.data.nome).toBe("Semana de Tecnologia");
      expect(resultado.data.cargaHoraria).toBe(20);
    }
  });

  it("rejeita todos os campos obrigatórios ausentes", () => {
    const resultado = eventoSchema.safeParse({});

    expect(resultado.success).toBe(false);

    if (!resultado.success) {
      const erros = resultado.error.flatten().fieldErrors;
      const campos = [
        "nome",
        "dataInicio",
        "dataFim",
        "cargaHoraria",
        "local",
        "responsavelNome",
        "descricao",
      ] as const;

      for (const campo of campos) {
        expect(erros[campo]).toBeDefined();
      }
    }
  });

  it("rejeita campos obrigatórios apenas com espaços", () => {
    const resultado = eventoSchema.safeParse({
      ...DADOS_VALIDOS,
      nome: "   ",
      local: "   ",
      responsavelNome: "   ",
      descricao: "   ",
    });

    expect(resultado.success).toBe(false);

    if (!resultado.success) {
      const erros = resultado.error.flatten().fieldErrors;
      expect(erros.nome).toBeDefined();
      expect(erros.local).toBeDefined();
      expect(erros.responsavelNome).toBeDefined();
      expect(erros.descricao).toBeDefined();
    }
  });

  it("rejeita datas inválidas", () => {
    const resultado = eventoSchema.safeParse({
      ...DADOS_VALIDOS,
      dataInicio: "2026-02-30",
    });

    expect(resultado.success).toBe(false);

    if (!resultado.success) {
      expect(resultado.error.flatten().fieldErrors.dataInicio).toBeDefined();
    }
  });

  it("rejeita data de término anterior à data de início", () => {
    const resultado = eventoSchema.safeParse({
      ...DADOS_VALIDOS,
      dataInicio: "2026-11-27",
      dataFim: "2026-11-23",
    });

    expect(resultado.success).toBe(false);

    if (!resultado.success) {
      expect(resultado.error.flatten().fieldErrors.dataFim).toBeDefined();
    }
  });

  it("rejeita carga horária fora dos limites ou fracionada", () => {
    for (const cargaHoraria of [0, -1, 201, 1.5, "abc"]) {
      const resultado = eventoSchema.safeParse({
        ...DADOS_VALIDOS,
        cargaHoraria,
      });

      expect(resultado.success).toBe(false);
    }
  });
});

describe("persistência de eventos", () => {
  it("cria um evento e o recupera pelo identificador", async () => {
    const evento = await criarEvento(banco.db, DADOS_VALIDOS);

    expect(evento.id).toBeGreaterThan(0);
    expect(evento).toMatchObject({
      ...DADOS_VALIDOS,
      publicado: false,
    });

    const encontrado = await buscarEvento(banco.db, evento.id);

    expect(encontrado).toEqual(evento);
  });

  it("lista eventos em ordem de data de início", async () => {
    const primeiro = await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Primeiro evento",
      dataInicio: "2026-11-20",
      dataFim: "2026-11-21",
    });
    const segundo = await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Segundo evento",
      dataInicio: "2026-11-25",
      dataFim: "2026-11-26",
    });

    const eventos = await listarEventos(banco.db);

    expect(eventos.map((evento) => evento.id)).toEqual([
      primeiro.id,
      segundo.id,
    ]);
  });

  it("atualiza o evento sem alterar id, criação, publicação ou inscrições", async () => {
    const evento = await criarEvento(banco.db, DADOS_VALIDOS);
    const [inscricao] = await banco.db
      .insert(schema.inscricoes)
      .values({
        eventoId: evento.id,
        nome: "Ana Souza",
        email: "ana@example.com",
        codigoCertificado: "certificado-ana",
      })
      .returning();

    const atualizado = await atualizarEvento(banco.db, evento.id, {
      ...DADOS_VALIDOS,
      nome: "Semana de Tecnologia Atualizada",
      cargaHoraria: 40,
    });

    expect(atualizado).toMatchObject({
      id: evento.id,
      nome: "Semana de Tecnologia Atualizada",
      cargaHoraria: 40,
      publicado: evento.publicado,
      criadoEm: evento.criadoEm,
    });

    const relido = await buscarEvento(banco.db, evento.id);
    expect(relido?.nome).toBe("Semana de Tecnologia Atualizada");
    expect(relido?.cargaHoraria).toBe(40);

    const [inscricaoRelida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(inscricaoRelida?.eventoId).toBe(evento.id);
    expect(inscricaoRelida?.nome).toBe("Ana Souza");
  });

  it("retorna undefined ao tentar editar evento inexistente", async () => {
    const atualizado = await atualizarEvento(
      banco.db,
      999999,
      DADOS_VALIDOS,
    );

    expect(atualizado).toBeUndefined();
    expect(await listarEventos(banco.db)).toHaveLength(0);
  });
});

describe("publicação de eventos", () => {
  it("publica evento preservando os demais dados e inscrições", async () => {
    const evento = await criarEvento(banco.db, DADOS_VALIDOS);
    const [inscricao] = await banco.db
      .insert(schema.inscricoes)
      .values({
        eventoId: evento.id,
        nome: "Ana Souza",
        email: "ana@example.com",
        codigoCertificado: "certificado-publicacao",
      })
      .returning();

    const publicado = await definirPublicacaoEvento(banco.db, evento.id, true);

    expect(publicado).toEqual({ ...evento, publicado: true });

    const relido = await buscarEvento(banco.db, evento.id);
    expect(relido).toEqual(publicado);

    const [eventoNaListagem] = await listarEventos(banco.db);
    expect(eventoNaListagem?.publicado).toBe(true);

    const [inscricaoRelida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(inscricaoRelida).toMatchObject({
      id: inscricao.id,
      eventoId: evento.id,
      nome: "Ana Souza",
      codigoCertificado: "certificado-publicacao",
    });
  });

  it("despublica evento preservando os demais dados e inscrições", async () => {
    const evento = await criarEvento(banco.db, DADOS_VALIDOS);
    await definirPublicacaoEvento(banco.db, evento.id, true);

    const [inscricao] = await banco.db
      .insert(schema.inscricoes)
      .values({
        eventoId: evento.id,
        nome: "Bruno Lima",
        email: "bruno@example.com",
        codigoCertificado: "certificado-despublicacao",
      })
      .returning();

    const despublicado = await definirPublicacaoEvento(
      banco.db,
      evento.id,
      false,
    );

    expect(despublicado).toEqual({ ...evento, publicado: false });

    const relido = await buscarEvento(banco.db, evento.id);
    expect(relido).toEqual(despublicado);

    const [inscricaoRelida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(inscricaoRelida).toMatchObject({
      id: inscricao.id,
      eventoId: evento.id,
      nome: "Bruno Lima",
      codigoCertificado: "certificado-despublicacao",
    });
  });

  it("é idempotente em publicações e despublicações repetidas", async () => {
    const evento = await criarEvento(banco.db, DADOS_VALIDOS);

    const primeiraPublicacao = await definirPublicacaoEvento(
      banco.db,
      evento.id,
      true,
    );
    const segundaPublicacao = await definirPublicacaoEvento(
      banco.db,
      evento.id,
      true,
    );

    expect(segundaPublicacao).toEqual(primeiraPublicacao);
    expect(segundaPublicacao).toEqual({ ...evento, publicado: true });

    const primeiraDespublicacao = await definirPublicacaoEvento(
      banco.db,
      evento.id,
      false,
    );
    const segundaDespublicacao = await definirPublicacaoEvento(
      banco.db,
      evento.id,
      false,
    );

    expect(segundaDespublicacao).toEqual(primeiraDespublicacao);
    expect(segundaDespublicacao).toEqual({ ...evento, publicado: false });
  });

  it("retorna undefined ao publicar ou despublicar evento inexistente", async () => {
    await expect(
      definirPublicacaoEvento(banco.db, 999999, true),
    ).resolves.toBeUndefined();
    await expect(
      definirPublicacaoEvento(banco.db, 999999, false),
    ).resolves.toBeUndefined();
  });
});

describe("listagem pública de eventos", () => {
  it("lista apenas eventos publicados preservando os dados cadastrados", async () => {
    const publicado = await criarEvento(banco.db, DADOS_VALIDOS);
    await definirPublicacaoEvento(banco.db, publicado.id, true);

    await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Evento ainda não publicado",
      dataInicio: "2026-11-20",
      dataFim: "2026-11-21",
    });

    const eventos = await listarEventosPublicados(banco.db);

    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toEqual({ ...publicado, publicado: true });
  });

  it("retorna lista vazia quando não há eventos publicados", async () => {
    await criarEvento(banco.db, DADOS_VALIDOS);

    expect(await listarEventosPublicados(banco.db)).toEqual([]);
  });

  it("ordena eventos publicados por data de início", async () => {
    const segundo = await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Segundo evento",
      dataInicio: "2026-11-25",
      dataFim: "2026-11-26",
    });
    const primeiro = await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Primeiro evento",
      dataInicio: "2026-11-20",
      dataFim: "2026-11-21",
    });
    const terceiro = await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Terceiro evento",
      dataInicio: "2026-11-30",
      dataFim: "2026-12-01",
    });
    const naoPublicado = await criarEvento(banco.db, {
      ...DADOS_VALIDOS,
      nome: "Evento não publicado",
      dataInicio: "2026-11-18",
      dataFim: "2026-11-19",
    });

    for (const evento of [segundo, primeiro, terceiro]) {
      await definirPublicacaoEvento(banco.db, evento.id, true);
    }

    const eventos = await listarEventosPublicados(banco.db);

    expect(eventos.map((evento) => evento.id)).toEqual([
      primeiro.id,
      segundo.id,
      terceiro.id,
    ]);
    expect(eventos.some((evento) => evento.id === naoPublicado.id)).toBe(false);
  });

  it("reflete a publicação e a despublicação do RF02", async () => {
    const evento = await criarEvento(banco.db, DADOS_VALIDOS);

    expect(await listarEventosPublicados(banco.db)).toEqual([]);

    await definirPublicacaoEvento(banco.db, evento.id, true);
    expect(await listarEventosPublicados(banco.db)).toEqual([
      { ...evento, publicado: true },
    ]);

    await definirPublicacaoEvento(banco.db, evento.id, false);
    expect(await listarEventosPublicados(banco.db)).toEqual([]);
  });
});
