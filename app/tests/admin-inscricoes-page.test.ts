import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ParticipantesDoEventoPage from "../src/app/admin/eventos/[id]/inscricoes/page";
import { buscarEvento, type Evento } from "../src/lib/eventos";
import {
  listarInscricoesPorEvento,
  type ParticipanteDoEvento,
} from "../src/lib/inscricoes";
import { iniciarSessaoAdmin } from "../src/lib/session";
import { ArmazemCookiesFake } from "./helpers/cookie-store";

const estado = vi.hoisted(() => ({
  armazem: undefined as unknown,
  evento: undefined as Evento | undefined,
  participantes: [] as ParticipanteDoEvento[],
  naoEncontrado: vi.fn((): never => {
    throw new Error("nao-encontrado");
  }),
  redirecionar: vi.fn((destino: string): never => {
    throw new Error(`redirecionado:${destino}`);
  }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => estado.armazem,
}));

vi.mock("next/navigation", () => ({
  notFound: estado.naoEncontrado,
  redirect: estado.redirecionar,
}));

vi.mock("next/link", async () => {
  const { createElement } = await import("react");

  return {
    default: ({
      href,
      children,
    }: {
      href: string;
      children: ReactNode;
    }) => createElement("a", { href }, children),
  };
});

vi.mock("../src/db/client", () => ({
  db: { marca: "banco-mock" },
}));

vi.mock("../src/lib/eventos", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/eventos")>();
  return {
    ...actual,
    buscarEvento: vi.fn(async () => estado.evento),
  };
});

vi.mock("../src/lib/inscricoes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/inscricoes")>();
  return {
    ...actual,
    listarInscricoesPorEvento: vi.fn(async () => estado.participantes),
  };
});

vi.mock("../src/app/admin/eventos/[id]/inscricoes/actions", () => ({
  marcarPresenca: vi.fn(),
  removerPresenca: vi.fn(),
}));

const SEGREDO_TESTE = "segredo-de-teste-com-mais-de-32-caracteres";
const SENHA_TESTE = "senha-de-teste";

const EVENTO: Evento = {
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

const PARTICIPANTES: ParticipanteDoEvento[] = [
  {
    id: 11,
    nome: "Ana Souza",
    email: "ana@example.com",
    instituicao: "IFSul",
    presente: true,
    presenteEm: "2026-11-30T12:00:00.000Z",
    criadoEm: "2026-11-30T10:00:00.000Z",
    certificadoDisponivel: true,
  },
  {
    id: 12,
    nome: "Bia Lima",
    email: "bia@example.com",
    instituicao: null,
    presente: false,
    presenteEm: null,
    criadoEm: "2026-11-30T11:00:00.000Z",
    certificadoDisponivel: false,
  },
];

function armazemAtual(): ArmazemCookiesFake {
  return estado.armazem as ArmazemCookiesFake;
}

async function autenticar(): Promise<void> {
  await iniciarSessaoAdmin(armazemAtual());
}

async function renderizarPagina(
  id = "1",
  parametros: Record<string, string | string[] | undefined> = {},
): Promise<string> {
  return renderToStaticMarkup(
    await ParticipantesDoEventoPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve(parametros),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SEGREDO_TESTE);
  vi.stubEnv("ADMIN_PASSWORD", SENHA_TESTE);
  estado.armazem = new ArmazemCookiesFake();
  estado.evento = EVENTO;
  estado.participantes = PARTICIPANTES;
  estado.naoEncontrado.mockClear();
  estado.redirecionar.mockClear();
  vi.mocked(buscarEvento).mockClear();
  vi.mocked(listarInscricoesPorEvento).mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("página administrativa de participantes", () => {
  it("exibe o evento selecionado e os dados cadastrais dos participantes", async () => {
    await autenticar();

    const html = await renderizarPagina();

    expect(html).toContain(EVENTO.nome);
    expect(html).toContain("23/11/2026");
    expect(html).toContain("27/11/2026");
    expect(html).toContain("20 h");
    expect(html).toContain("Publicado");
    expect(html).toContain("Ana Souza");
    expect(html).toContain("ana@example.com");
    expect(html).toContain("IFSul");
    expect(html).toContain("Bia Lima");
    expect(html).toContain("bia@example.com");
    expect(html).toContain("Não informada");
    expect(html).toContain("30/11/2026");
    expect(html).toContain("2 participantes inscritos");
    expect(html).toContain("Presente");
    expect(html).toContain("Não registrada");
    expect(html).toContain("12:00");
    expect(html).toContain("Remover presença");
    expect(html).toContain("Marcar presença");
    expect(html).toContain('aria-label="Remover presença de Ana Souza"');
    expect(html).toContain('aria-label="Marcar presença de Bia Lima"');
    expect(html).toContain("Baixar certificado");
    expect(html).toContain(
      'href="/admin/eventos/1/inscricoes/11/certificado"',
    );
    expect(html).not.toContain(
      'href="/admin/eventos/1/inscricoes/12/certificado"',
    );
    expect(html).toContain("Voltar para eventos");
    expect(html).toContain('href="/admin"');
    expect(html).not.toContain("CERT-");
  });

  it("não exibe link de certificado para presente sem código", async () => {
    await autenticar();
    estado.participantes = [
      {
        ...PARTICIPANTES[0],
        certificadoDisponivel: false,
      },
    ];

    const html = await renderizarPagina();

    expect(html).toContain("Código indisponível");
    expect(html).not.toContain("Baixar certificado");
    expect(html).not.toContain(
      'href="/admin/eventos/1/inscricoes/11/certificado"',
    );
  });

  it("exibe mensagem de sucesso após atualizar a presença", async () => {
    await autenticar();

    const html = await renderizarPagina("1", { presenca: "atualizada" });

    expect(html).toContain("Presença atualizada com sucesso.");
  });

  it("exibe mensagens de erro de presença", async () => {
    await autenticar();

    const erros = [
      {
        parametros: { erro: "presenca" },
        mensagem: "Não foi possível atualizar a presença. Tente novamente.",
      },
      {
        parametros: { erro: "inscricao-nao-encontrada" },
        mensagem:
          "Inscrição não encontrada. Atualize a página e tente novamente.",
      },
      {
        parametros: { erro: "inscricao-invalida" },
        mensagem: "Inscrição inválida.",
      },
    ];

    for (const { parametros, mensagem } of erros) {
      const html = await renderizarPagina("1", parametros);
      expect(html).toContain(mensagem);
    }
  });

  it("consulta o evento e as inscrições pelo identificador da rota", async () => {
    await autenticar();
    estado.evento = { ...EVENTO, id: 42 };
    estado.participantes = [];

    await renderizarPagina("42");

    expect(buscarEvento).toHaveBeenCalledWith(expect.anything(), 42);
    expect(listarInscricoesPorEvento).toHaveBeenCalledWith(
      expect.anything(),
      42,
    );
  });

  it("exibe estado vazio quando o evento não possui inscrições", async () => {
    await autenticar();
    estado.participantes = [];

    const html = await renderizarPagina();

    expect(html).toContain("Este evento ainda não possui inscrições.");
    expect(html).toContain("Nenhum participante inscrito");
    expect(html).toContain("Editar evento");
    expect(html).toContain("Abrir página de inscrição");
    expect(html).toContain('href="/admin/eventos/1/editar"');
    expect(html).toContain('href="/eventos/1"');
    expect(html).not.toContain("<table");
  });

  it("exibe a quantidade no singular para um participante", async () => {
    await autenticar();
    estado.participantes = [PARTICIPANTES[0]];

    const html = await renderizarPagina();

    expect(html).toContain("1 participante inscrito");
  });

  it("permite consultar participantes de evento não publicado", async () => {
    await autenticar();
    estado.evento = { ...EVENTO, publicado: false };

    const html = await renderizarPagina();

    expect(html).toContain("Não publicado");
    expect(html).toContain("Ana Souza");
  });

  it("redireciona visitante sem sessão para o login", async () => {
    await expect(renderizarPagina()).rejects.toThrow("redirecionado:/login");

    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
    expect(buscarEvento).not.toHaveBeenCalled();
    expect(listarInscricoesPorEvento).not.toHaveBeenCalled();
  });

  it("responde com não encontrado para identificador inválido", async () => {
    await autenticar();

    await expect(renderizarPagina("invalido")).rejects.toThrow(
      "nao-encontrado",
    );

    expect(buscarEvento).not.toHaveBeenCalled();
    expect(listarInscricoesPorEvento).not.toHaveBeenCalled();
  });

  it("responde com não encontrado para evento inexistente sem consultar inscrições", async () => {
    await autenticar();
    estado.evento = undefined;

    await expect(renderizarPagina("999")).rejects.toThrow("nao-encontrado");

    expect(buscarEvento).toHaveBeenCalledWith(expect.anything(), 999);
    expect(listarInscricoesPorEvento).not.toHaveBeenCalled();
  });
});
