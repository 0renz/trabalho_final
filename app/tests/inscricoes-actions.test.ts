import { beforeEach, describe, expect, it, vi } from "vitest";
import { inscreverParticipante } from "../src/app/eventos/[id]/actions";
import {
  buscarEvento as buscarEventoNoBanco,
  type Evento,
} from "../src/lib/eventos";
import {
  CodigoCertificadoIndisponivelError,
  criarInscricao as criarInscricaoNoBanco,
  InscricaoDuplicadaError,
  MENSAGEM_INSCRICAO_DUPLICADA,
} from "../src/lib/inscricoes";

const estado = vi.hoisted(() => ({
  redirecionar: vi.fn((destino: string): never => {
    throw new Error(`redirecionado:${destino}`);
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: estado.redirecionar,
}));

vi.mock("../src/db/client", () => ({
  db: { marca: "banco-mock" },
}));

vi.mock("../src/lib/eventos", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/eventos")>();
  return {
    ...actual,
    buscarEvento: vi.fn(),
  };
});

vi.mock("../src/lib/inscricoes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/inscricoes")>();
  return {
    ...actual,
    criarInscricao: vi.fn(),
  };
});

const EVENTO_PUBLICADO: Evento = {
  id: 1,
  nome: "Semana Acadêmica de Computação 2026",
  descricao: "Palestras e oficinas sobre tecnologia.",
  dataInicio: "2026-11-23",
  dataFim: "2026-11-27",
  cargaHoraria: 20,
  local: "IFSul - Campus Passo Fundo",
  responsavelNome: "Coordenação do Curso",
  publicado: true,
  criadoEm: "2026-11-01T00:00:00.000Z",
};

const DADOS_FORMULARIO = {
  nome: "Ana Souza",
  email: "ana@example.com",
  instituicao: "IFSul",
};

const DADOS_NORMALIZADOS = {
  nome: "Ana Souza",
  email: "ana@example.com",
  instituicao: "IFSul",
};

const CODIGO_CERTIFICADO = `CERT-${"A".repeat(32)}`;

function criarFormData(
  alteracoes: Record<string, string | undefined> = {},
): FormData {
  const dados = { ...DADOS_FORMULARIO, ...alteracoes };
  const formData = new FormData();

  for (const [campo, valor] of Object.entries(dados)) {
    if (valor !== undefined) {
      formData.set(campo, valor);
    }
  }

  return formData;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(buscarEventoNoBanco).mockReset();
  vi.mocked(criarInscricaoNoBanco).mockReset();
});

describe("ação de inscrição pública", () => {
  it("rejeita identificador de evento inválido", async () => {
    for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const resultado = await inscreverParticipante(id, {}, criarFormData());

      expect(resultado).toEqual({ erroGeral: "Evento inválido." });
    }

    expect(buscarEventoNoBanco).not.toHaveBeenCalled();
    expect(criarInscricaoNoBanco).not.toHaveBeenCalled();
  });

  it("rejeita evento inexistente", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(undefined);

    const resultado = await inscreverParticipante(1, {}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Este evento não está disponível para inscrição.",
    });
    expect(criarInscricaoNoBanco).not.toHaveBeenCalled();
  });

  it("rejeita evento não publicado", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue({
      ...EVENTO_PUBLICADO,
      publicado: false,
    });

    const resultado = await inscreverParticipante(1, {}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Este evento não está disponível para inscrição.",
    });
    expect(criarInscricaoNoBanco).not.toHaveBeenCalled();
  });

  it("retorna erros de campo e não grava inscrição inválida", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);

    const resultado = await inscreverParticipante(
      1,
      {},
      criarFormData({ nome: "   ", email: "email-invalido" }),
    );

    expect(resultado.errosCampo?.nome).toBeDefined();
    expect(resultado.errosCampo?.email).toBeDefined();
    expect(criarInscricaoNoBanco).not.toHaveBeenCalled();
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });

  it("cria a inscrição para evento publicado e redireciona", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);
    vi.mocked(criarInscricaoNoBanco).mockResolvedValue({
      id: 10,
      eventoId: EVENTO_PUBLICADO.id,
      nome: DADOS_NORMALIZADOS.nome,
      email: DADOS_NORMALIZADOS.email,
      instituicao: DADOS_NORMALIZADOS.instituicao,
      presente: false,
      presenteEm: null,
      codigoCertificado: CODIGO_CERTIFICADO,
      criadoEm: "2026-11-30T00:00:00.000Z",
    });

    await expect(
      inscreverParticipante(
        1,
        {},
        criarFormData({
          nome: "  Ana Souza  ",
          email: "  ANA@EXAMPLE.COM  ",
          instituicao: "  IFSul  ",
        }),
      ),
    ).rejects.toThrow("redirecionado:/eventos/1?inscricao=sucesso");

    expect(buscarEventoNoBanco).toHaveBeenCalledWith(expect.anything(), 1);
    expect(criarInscricaoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      DADOS_NORMALIZADOS,
    );
    expect(estado.redirecionar).toHaveBeenCalledWith(
      "/eventos/1?inscricao=sucesso",
    );
  });

  it("ignora código de certificado enviado pelo cliente", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);
    vi.mocked(criarInscricaoNoBanco).mockResolvedValue({
      id: 10,
      eventoId: EVENTO_PUBLICADO.id,
      nome: DADOS_NORMALIZADOS.nome,
      email: DADOS_NORMALIZADOS.email,
      instituicao: DADOS_NORMALIZADOS.instituicao,
      presente: false,
      presenteEm: null,
      codigoCertificado: CODIGO_CERTIFICADO,
      criadoEm: "2026-11-30T00:00:00.000Z",
    });

    await expect(
      inscreverParticipante(
        1,
        {},
        criarFormData({ codigoCertificado: "CODIGO-DO-CLIENTE" }),
      ),
    ).rejects.toThrow("redirecionado:/eventos/1?inscricao=sucesso");

    expect(criarInscricaoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      DADOS_NORMALIZADOS,
    );
  });

  it("normaliza instituição vazia para nulo", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);
    vi.mocked(criarInscricaoNoBanco).mockResolvedValue({
      id: 10,
      eventoId: EVENTO_PUBLICADO.id,
      nome: DADOS_NORMALIZADOS.nome,
      email: DADOS_NORMALIZADOS.email,
      instituicao: null,
      presente: false,
      presenteEm: null,
      codigoCertificado: CODIGO_CERTIFICADO,
      criadoEm: "2026-11-30T00:00:00.000Z",
    });

    await expect(
      inscreverParticipante(1, {}, criarFormData({ instituicao: "   " })),
    ).rejects.toThrow("redirecionado:/eventos/1?inscricao=sucesso");

    expect(criarInscricaoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      { ...DADOS_NORMALIZADOS, instituicao: null },
    );
  });

  it("retorna erro geral quando a consulta do evento falha", async () => {
    vi.mocked(buscarEventoNoBanco).mockRejectedValue(new Error("falha"));

    const resultado = await inscreverParticipante(1, {}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Não foi possível carregar o evento. Tente novamente.",
    });
    expect(criarInscricaoNoBanco).not.toHaveBeenCalled();
  });

  it("retorna erro no campo e-mail quando a inscrição está duplicada", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);
    vi.mocked(criarInscricaoNoBanco).mockRejectedValue(
      new InscricaoDuplicadaError(),
    );

    const resultado = await inscreverParticipante(1, {}, criarFormData());

    expect(resultado).toEqual({
      errosCampo: { email: [MENSAGEM_INSCRICAO_DUPLICADA] },
    });
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });

  it("retorna erro geral quando não consegue gerar código único", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);
    vi.mocked(criarInscricaoNoBanco).mockRejectedValue(
      new CodigoCertificadoIndisponivelError(),
    );

    const resultado = await inscreverParticipante(1, {}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Não foi possível realizar a inscrição. Tente novamente.",
    });
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });

  it("retorna erro geral quando a gravação falha", async () => {
    vi.mocked(buscarEventoNoBanco).mockResolvedValue(EVENTO_PUBLICADO);
    vi.mocked(criarInscricaoNoBanco).mockRejectedValue(new Error("falha"));

    const resultado = await inscreverParticipante(1, {}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Não foi possível realizar a inscrição. Tente novamente.",
    });
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });
});
