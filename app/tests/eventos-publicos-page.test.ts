import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EventosPublicosPage from "../src/app/eventos/page";
import type { Evento } from "../src/lib/eventos";

const estado = vi.hoisted(() => ({
  eventos: [] as Evento[],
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

vi.mock("../src/db/client", () => ({
  db: {},
}));

vi.mock("../src/lib/eventos", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/eventos")>();
  return {
    ...actual,
    listarEventosPublicados: vi.fn(async () => estado.eventos),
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

const EVENTO_NAO_PUBLICADO: Evento = {
  ...EVENTO_PUBLICADO,
  id: 2,
  nome: "Evento interno da coordenação",
  publicado: false,
};

async function renderizarPagina(): Promise<string> {
  return renderToStaticMarkup(await EventosPublicosPage());
}

beforeEach(() => {
  estado.eventos = [];
});

describe("página pública de eventos", () => {
  it("é acessível sem autenticação e não lê cookies", async () => {
    estado.eventos = [EVENTO_PUBLICADO];

    const html = await renderizarPagina();

    expect(html).toContain("Eventos disponíveis");
  });

  it("exibe os dados dos eventos publicados", async () => {
    estado.eventos = [EVENTO_PUBLICADO];

    const html = await renderizarPagina();

    expect(html).toContain(EVENTO_PUBLICADO.nome);
    expect(html).toContain("23/11/2026");
    expect(html).toContain("27/11/2026");
    expect(html).toContain("20 horas");
    expect(html).toContain(EVENTO_PUBLICADO.local);
    expect(html).toContain(EVENTO_PUBLICADO.responsavelNome);
  });

  it("não exibe eventos não publicados e oferece acesso à coordenação", async () => {
    estado.eventos = [EVENTO_PUBLICADO];

    const html = await renderizarPagina();

    expect(html).not.toContain(EVENTO_NAO_PUBLICADO.nome);
    expect(html).not.toContain('href="/admin');
    expect(html).toContain('href="/login"');
    expect(html).toContain("Coordenação");
  });

  it("oferece acesso à página individual de inscrição", async () => {
    estado.eventos = [EVENTO_PUBLICADO];

    const html = await renderizarPagina();

    expect(html).toContain('href="/eventos/1"');
    expect(html).toContain("Ver detalhes e inscrever-se");
    expect(html).toContain('href="/certificados"');
    expect(html).toContain("Certificados");
  });

  it("exibe mensagem informativa quando não há eventos publicados", async () => {
    const html = await renderizarPagina();

    expect(html).toContain("Não há eventos disponíveis no momento.");
  });
});
