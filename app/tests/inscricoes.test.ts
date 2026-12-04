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
import { PADRAO_CODIGO_CERTIFICADO } from "../src/lib/codigos-certificado";
import {
  criarInscricao,
  definirPresenca,
  InscricaoDuplicadaError,
  inscricaoJaExiste,
  inscricaoSchema,
  LIMITE_INSTITUICAO_INSCRICAO,
  LIMITE_NOME_INSCRICAO,
  listarInscricoesPorEvento,
  MENSAGEM_INSCRICAO_DUPLICADA,
} from "../src/lib/inscricoes";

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

async function inserirInscricao(
  eventoId: number,
  nome: string,
  email: string,
  criadoEm: string,
  instituicao: string | null = "IFSul",
  codigoCertificado: string | null = `certificado-${email}`,
) {
  const [inscricao] = await banco.db
    .insert(schema.inscricoes)
    .values({
      eventoId,
      nome,
      email,
      instituicao,
      codigoCertificado,
      criadoEm,
    })
    .returning();

  return inscricao;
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
      email: "  ANA@EXAMPLE.COM  ",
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

  it("aceita nome, e-mail e instituição nos limites máximos", () => {
    const emailNoLimite = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`;

    const resultado = inscricaoSchema.safeParse({
      nome: "a".repeat(LIMITE_NOME_INSCRICAO),
      email: emailNoLimite,
      instituicao: "b".repeat(LIMITE_INSTITUICAO_INSCRICAO),
    });

    expect(resultado.success).toBe(true);
  });

  it("rejeita textos acima dos limites", () => {
    const emailLongo = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(62)}`;

    const resultados = [
      inscricaoSchema.safeParse({
        ...DADOS_VALIDOS,
        nome: "a".repeat(LIMITE_NOME_INSCRICAO + 1),
      }),
      inscricaoSchema.safeParse({
        ...DADOS_VALIDOS,
        email: emailLongo,
      }),
      inscricaoSchema.safeParse({
        ...DADOS_VALIDOS,
        instituicao: "a".repeat(LIMITE_INSTITUICAO_INSCRICAO + 1),
      }),
    ];

    for (const resultado of resultados) {
      expect(resultado.success).toBe(false);
    }
  });
});

describe("persistência de inscrições", () => {
  it("cria inscrição publicada com código de certificado", async () => {
    const evento = await criarEvento();

    const inscricao = await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);

    expect(inscricao).toMatchObject({
      eventoId: evento.id,
      ...DADOS_VALIDOS,
      presente: false,
      presenteEm: null,
    });
    expect(inscricao.codigoCertificado).toMatch(PADRAO_CODIGO_CERTIFICADO);
    expect(inscricao.id).toBeGreaterThan(0);
    expect(inscricao.criadoEm).toBeTruthy();

    const [relida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, inscricao.id));

    expect(relida).toEqual(inscricao);
  });

  it("gera códigos diferentes e associa cada código à inscrição correta", async () => {
    const evento = await criarEvento();

    const primeira = await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);
    const segunda = await criarInscricao(banco.db, evento.id, {
      ...DADOS_VALIDOS,
      email: "bia@example.com",
    });

    const codigoPrimeira = primeira.codigoCertificado;

    if (!codigoPrimeira) {
      throw new Error("A primeira inscrição deveria ter código.");
    }

    expect(codigoPrimeira).toMatch(PADRAO_CODIGO_CERTIFICADO);
    expect(segunda.codigoCertificado).toMatch(PADRAO_CODIGO_CERTIFICADO);
    expect(segunda.codigoCertificado).not.toBe(codigoPrimeira);

    const [porCodigo] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.codigoCertificado, codigoPrimeira));

    expect(porCodigo).toMatchObject({
      id: primeira.id,
      email: primeira.email,
      nome: primeira.nome,
    });
  });

  it("grava o e-mail normalizado", async () => {
    const evento = await criarEvento();

    const inscricao = await criarInscricao(banco.db, evento.id, {
      ...DADOS_VALIDOS,
      email: "  ANA@EXAMPLE.COM  ",
    });

    expect(inscricao.email).toBe("ana@example.com");
  });

  it("impede e-mail duplicado no mesmo evento ignorando maiúsculas", async () => {
    const evento = await criarEvento();

    await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);

    await expect(
      criarInscricao(banco.db, evento.id, {
        ...DADOS_VALIDOS,
        email: "ANA@EXAMPLE.COM",
      }),
    ).rejects.toMatchObject({
      name: "InscricaoDuplicadaError",
      message: MENSAGEM_INSCRICAO_DUPLICADA,
    });

    const registros = await banco.db.select().from(schema.inscricoes);
    expect(registros).toHaveLength(1);
  });

  it("permite e-mails diferentes no mesmo evento", async () => {
    const evento = await criarEvento();

    await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);
    await criarInscricao(banco.db, evento.id, {
      ...DADOS_VALIDOS,
      email: "bia@example.com",
    });

    const registros = await banco.db.select().from(schema.inscricoes);
    expect(registros).toHaveLength(2);
  });

  it("identifica inscrição existente sem diferenciar maiúsculas", async () => {
    const evento = await criarEvento();
    const outroEvento = await criarEvento("Outro evento");

    await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);

    await expect(
      inscricaoJaExiste(banco.db, evento.id, "ANA@EXAMPLE.COM"),
    ).resolves.toBe(true);
    await expect(
      inscricaoJaExiste(banco.db, evento.id, "bia@example.com"),
    ).resolves.toBe(false);
    await expect(
      inscricaoJaExiste(banco.db, outroEvento.id, DADOS_VALIDOS.email),
    ).resolves.toBe(false);
  });

  it("lança InscricaoDuplicadaError com a mensagem dedicada", async () => {
    const evento = await criarEvento();

    await criarInscricao(banco.db, evento.id, DADOS_VALIDOS);

    await expect(
      criarInscricao(banco.db, evento.id, DADOS_VALIDOS),
    ).rejects.toBeInstanceOf(InscricaoDuplicadaError);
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

    const primeira = await criarInscricao(
      banco.db,
      primeiroEvento.id,
      DADOS_VALIDOS,
    );
    const segunda = await criarInscricao(
      banco.db,
      segundoEvento.id,
      DADOS_VALIDOS,
    );

    const registros = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.email, DADOS_VALIDOS.email));

    expect(registros).toHaveLength(2);
    expect(primeira.codigoCertificado).toMatch(PADRAO_CODIGO_CERTIFICADO);
    expect(segunda.codigoCertificado).toMatch(PADRAO_CODIGO_CERTIFICADO);
    expect(segunda.codigoCertificado).not.toBe(primeira.codigoCertificado);
  });
});

describe("listagem administrativa de inscrições", () => {
  it("lista somente as inscrições do evento e preserva os dados cadastrais", async () => {
    const evento = await criarEvento("Evento selecionado");
    const outroEvento = await criarEvento("Outro evento");

    const ana = await inserirInscricao(
      evento.id,
      "Ana Souza",
      "ana@example.com",
      "2026-11-30T10:00:00.000Z",
    );
    await inserirInscricao(
      outroEvento.id,
      "Bia Lima",
      "bia@example.com",
      "2026-11-30T11:00:00.000Z",
    );

    const participantes = await listarInscricoesPorEvento(banco.db, evento.id);

    expect(participantes).toEqual([
      {
        id: ana.id,
        nome: "Ana Souza",
        email: "ana@example.com",
        instituicao: "IFSul",
        presente: false,
        presenteEm: null,
        criadoEm: "2026-11-30T10:00:00.000Z",
        certificadoDisponivel: false,
      },
    ]);
    expect(participantes[0]).not.toHaveProperty("codigoCertificado");
  });

  it("retorna lista vazia para evento sem inscrições", async () => {
    const evento = await criarEvento("Evento sem inscrições");

    await expect(
      listarInscricoesPorEvento(banco.db, evento.id),
    ).resolves.toEqual([]);
  });

  it("retorna lista vazia para evento inexistente", async () => {
    await expect(listarInscricoesPorEvento(banco.db, 9999)).resolves.toEqual(
      [],
    );
  });

  it("ordena por data de inscrição e usa o identificador como desempate", async () => {
    const evento = await criarEvento("Evento com ordenação");

    const maisRecente = await inserirInscricao(
      evento.id,
      "Carlos Tarde",
      "carlos@example.com",
      "2026-11-30T12:00:00.000Z",
    );
    const primeiroEmpate = await inserirInscricao(
      evento.id,
      "Ana Manhã",
      "ana@example.com",
      "2026-11-30T08:00:00.000Z",
    );
    const segundoEmpate = await inserirInscricao(
      evento.id,
      "Bia Manhã",
      "bia@example.com",
      "2026-11-30T08:00:00.000Z",
    );

    const participantes = await listarInscricoesPorEvento(banco.db, evento.id);

    expect(participantes.map((participante) => participante.id)).toEqual([
      primeiroEmpate.id,
      segundoEmpate.id,
      maisRecente.id,
    ]);
  });

  it("preserva instituição ausente como nula", async () => {
    const evento = await criarEvento("Evento com instituição opcional");
    const participante = await inserirInscricao(
      evento.id,
      "Diego Alves",
      "diego@example.com",
      "2026-11-30T09:00:00.000Z",
      null,
    );

    const [listado] = await listarInscricoesPorEvento(banco.db, evento.id);

    expect(listado).toMatchObject({
      id: participante.id,
      nome: participante.nome,
      email: participante.email,
      instituicao: null,
      criadoEm: participante.criadoEm,
    });
  });
});

describe("controle de presença", () => {
  it("marca presença com data e horário e preserva os demais dados", async () => {
    const evento = await criarEvento("Evento com presença");
    const participante = await inserirInscricao(
      evento.id,
      "Ana Souza",
      "ana@example.com",
      "2026-11-30T10:00:00.000Z",
    );
    const agora = new Date("2026-12-01T15:30:00.000Z");

    const atualizada = await definirPresenca(
      banco.db,
      evento.id,
      participante.id,
      true,
      agora,
    );

    expect(atualizada).toMatchObject({
      id: participante.id,
      eventoId: evento.id,
      nome: participante.nome,
      email: participante.email,
      instituicao: participante.instituicao,
      presente: true,
      presenteEm: agora.toISOString(),
      codigoCertificado: participante.codigoCertificado,
      criadoEm: participante.criadoEm,
    });

    const [relida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, participante.id));

    expect(relida).toEqual(atualizada);
  });

  it("remove presença e limpa a data e o horário", async () => {
    const evento = await criarEvento("Evento com remoção de presença");
    const participante = await inserirInscricao(
      evento.id,
      "Bia Lima",
      "bia@example.com",
      "2026-11-30T10:00:00.000Z",
    );

    await definirPresenca(
      banco.db,
      evento.id,
      participante.id,
      true,
      new Date("2026-12-01T15:30:00.000Z"),
    );

    const removida = await definirPresenca(
      banco.db,
      evento.id,
      participante.id,
      false,
      new Date("2026-12-01T16:00:00.000Z"),
    );

    expect(removida).toMatchObject({
      id: participante.id,
      presente: false,
      presenteEm: null,
    });

    const [relida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, participante.id));

    expect(relida).toEqual(removida);
  });

  it("não altera inscrição pertencente a outro evento", async () => {
    const evento = await criarEvento("Evento correto");
    const outroEvento = await criarEvento("Outro evento");
    const participante = await inserirInscricao(
      evento.id,
      "Carlos Dias",
      "carlos@example.com",
      "2026-11-30T10:00:00.000Z",
    );

    const resultado = await definirPresenca(
      banco.db,
      outroEvento.id,
      participante.id,
      true,
    );

    expect(resultado).toBeUndefined();

    const [relida] = await banco.db
      .select()
      .from(schema.inscricoes)
      .where(eq(schema.inscricoes.id, participante.id));

    expect(relida?.presente).toBe(false);
    expect(relida?.presenteEm).toBeNull();
  });

  it("retorna undefined para inscrição inexistente", async () => {
    const evento = await criarEvento("Evento sem inscrição correspondente");

    await expect(
      definirPresenca(banco.db, evento.id, 9999, true),
    ).resolves.toBeUndefined();
  });

  it("reflete a presença atualizada na listagem do evento", async () => {
    const evento = await criarEvento("Evento com listagem de presença");
    const participante = await inserirInscricao(
      evento.id,
      "Diego Alves",
      "diego@example.com",
      "2026-11-30T10:00:00.000Z",
    );
    const agora = new Date("2026-12-01T17:00:00.000Z");

    await definirPresenca(banco.db, evento.id, participante.id, true, agora);

    const [listado] = await listarInscricoesPorEvento(banco.db, evento.id);

    expect(listado).toMatchObject({
      id: participante.id,
      presente: true,
      presenteEm: agora.toISOString(),
      certificadoDisponivel: true,
    });
  });

  it("só disponibiliza certificado com presença e código", async () => {
    const evento = await criarEvento("Evento com certificados");
    const semPresenca = await inserirInscricao(
      evento.id,
      "Ana Souza",
      "ana@example.com",
      "2026-11-30T10:00:00.000Z",
    );
    const semCodigo = await inserirInscricao(
      evento.id,
      "Bia Lima",
      "bia@example.com",
      "2026-11-30T11:00:00.000Z",
      "IFSul",
      null,
    );

    await definirPresenca(banco.db, evento.id, semCodigo.id, true);

    const participantes = await listarInscricoesPorEvento(banco.db, evento.id);
    const porId = new Map(
      participantes.map((participante) => [participante.id, participante]),
    );

    expect(porId.get(semPresenca.id)?.certificadoDisponivel).toBe(false);
    expect(porId.get(semCodigo.id)?.certificadoDisponivel).toBe(false);
    expect(participantes[0]).not.toHaveProperty("codigoCertificado");
  });
});
