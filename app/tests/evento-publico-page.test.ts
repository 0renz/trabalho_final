import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EventoPublicoPage from "../src/app/eventos/[id]/page";
import { buscarEvento } from "../src/lib/eventos";
import type { Evento } from "../src/lib/eventos";

const estado = vi.hoisted(() => ({
  evento: undefined as Evento | undefined,
  listarInscricoes: vi.fn(),
  naoEncontrado: vi.fn((): never => {
    throw new Error("nao-encontrado");
  }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => {
    throw new Error("a página pública não deve acessar cookies");
  }),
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

vi.mock("next/navigation", () => ({
  notFound: estado.naoEncontrado,
}));

vi.mock("../src/db/client", () => ({
  db: {},
}));

vi.mock("../src/lib/eventos", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/eventos")>();
  return {
    ...actual,
    buscarEvento: vi.fn(async () => estado.evento),
  };
});

vi.mock("../src/lib/inscricoes", () => ({
  listarInscricoesPorEvento: estado.listarInscricoes,
}));

vi.mock("../src/app/eventos/[id]/actions", () => ({
  inscreverParticipante: vi.fn(),
}));

vi.mock("../src/app/eventos/[id]/formulario-inscricao", async () => {
  const { createElement } = await import("react");

  return {
    FormularioInscricao: () =>
      createElement("form", { "data-testid": "formulario-inscricao" }),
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

async function renderizarPagina(
  id = "1",
  inscricao?: string,
): Promise<string> {
  return renderToStaticMarkup(
    await EventoPublicoPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve(inscricao ? { inscricao } : {}),
    }),
  );
}

beforeEach(() => {
  estado.evento = EVENTO_PUBLICADO;
  estado.listarInscricoes.mockClear();
  estado.naoEncontrado.mockClear();
  vi.mocked(buscarEvento).mockClear();
});

describe("página pública individual de evento", () => {
  it("exibe os dados do evento e o formulário de inscrição", async () => {
    const html = await renderizarPagina();

    expect(html).toContain(EVENTO_PUBLICADO.nome);
    expect(html).toContain(EVENTO_PUBLICADO.descricao);
    expect(html).toContain("23/11/2026");
    expect(html).toContain("27/11/2026");
    expect(html).toContain("20 horas");
    expect(html).toContain(EVENTO_PUBLICADO.local);
    expect(html).toContain(EVENTO_PUBLICADO.responsavelNome);
    expect(html).toContain('data-testid="formulario-inscricao"');
    expect(html).toContain('href="/eventos"');
    expect(html).not.toContain('href="/admin');
    expect(html).toContain('href="/login"');
    expect(html).toContain("Coordenação");
  });

  it("consulta o evento pelo identificador da rota", async () => {
    await renderizarPagina("42");

    expect(buscarEvento).toHaveBeenCalledWith(expect.anything(), 42);
  });

  it("não consulta nem exibe inscrições administrativas", async () => {
    const html = await renderizarPagina();

    expect(estado.listarInscricoes).not.toHaveBeenCalled();
    expect(html).not.toContain("Participantes do evento");
    expect(html).not.toContain("CERT-");
  });

  it("exibe confirmação após a inscrição", async () => {
    const html = await renderizarPagina("1", "sucesso");

    expect(html).toContain("Inscrição realizada com sucesso.");
  });

  it("não exibe confirmação sem o parâmetro de sucesso", async () => {
    const html = await renderizarPagina();

    expect(html).not.toContain("Inscrição realizada com sucesso.");
  });

  it("responde com não encontrado para evento não publicado", async () => {
    estado.evento = { ...EVENTO_PUBLICADO, publicado: false };

    await expect(renderizarPagina()).rejects.toThrow("nao-encontrado");
  });

  it("responde com não encontrado para identificador inválido", async () => {
    await expect(renderizarPagina("invalido")).rejects.toThrow(
      "nao-encontrado",
    );

    expect(buscarEvento).not.toHaveBeenCalled();
  });
});
