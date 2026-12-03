import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "../src/app/admin/page";
import {
  DURACAO_SESSAO_SEGUNDOS,
  NOME_COOKIE_SESSAO,
  iniciarSessaoAdmin,
  obterSessaoAdmin,
} from "../src/lib/session";
import { ArmazemCookiesFake } from "./helpers/cookie-store";

const estado = vi.hoisted(() => ({
  armazem: undefined as unknown,
  eventos: [] as unknown[],
  redirecionar: vi.fn((destino: string): never => {
    throw new Error(`redirecionado:${destino}`);
  }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => estado.armazem,
}));

vi.mock("next/navigation", () => ({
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
  db: {},
}));

vi.mock("../src/lib/eventos", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/eventos")>();
  return {
    ...actual,
    listarEventos: vi.fn(async () => estado.eventos),
  };
});

const SEGREDO_TESTE = "segredo-de-teste-com-mais-de-32-caracteres";
const SENHA_TESTE = "senha-de-teste";

function usarArmazem(armazem: ArmazemCookiesFake) {
  estado.armazem = armazem;
}

function renderizarAdminPage(
  parametros: Record<string, string | string[] | undefined> = {},
) {
  return AdminPage({ searchParams: Promise.resolve(parametros) });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SEGREDO_TESTE);
  vi.stubEnv("ADMIN_PASSWORD", SENHA_TESTE);
  estado.eventos = [];
  estado.redirecionar.mockClear();
  usarArmazem(new ArmazemCookiesFake());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("página da área administrativa", () => {
  it("renderiza quando a sessão é válida", async () => {
    const armazem = new ArmazemCookiesFake();
    usarArmazem(armazem);
    await iniciarSessaoAdmin(armazem);

    await expect(renderizarAdminPage()).resolves.toBeTruthy();
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });

  it("orienta o uso do painel e oferece criação quando não há eventos", async () => {
    const armazem = new ArmazemCookiesFake();
    usarArmazem(armazem);
    await iniciarSessaoAdmin(armazem);

    const html = renderToStaticMarkup(await renderizarAdminPage());

    expect(html).toContain("Como gerenciar a Semana Acadêmica");
    expect(html).toContain("Você ainda não cadastrou eventos.");
    expect(html).toContain("Criar primeiro evento");
    expect(html).toContain('href="/admin/eventos/novo"');
  });

  it("exibe link para os participantes de cada evento", async () => {
    const armazem = new ArmazemCookiesFake();
    usarArmazem(armazem);
    await iniciarSessaoAdmin(armazem);
    estado.eventos = [
      {
        id: 7,
        nome: "Semana Acadêmica",
        descricao: "Evento de teste.",
        dataInicio: "2026-11-23",
        dataFim: "2026-11-27",
        cargaHoraria: 20,
        local: "Auditório",
        responsavelNome: "Coordenação",
        publicado: true,
        criadoEm: "2026-11-01T00:00:00.000Z",
      },
    ];

    const html = renderToStaticMarkup(await renderizarAdminPage());

    expect(html).toContain('href="/admin/eventos/7/inscricoes"');
    expect(html).toContain("Participantes");
  });

  it("redireciona para o login sem sessão", async () => {
    await expect(renderizarAdminPage()).rejects.toThrow("redirecionado:/login");
    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
  });

  it("redireciona para o login com cookie adulterado", async () => {
    const armazem = new ArmazemCookiesFake();
    usarArmazem(armazem);
    await iniciarSessaoAdmin(armazem);

    const original = armazem.get(NOME_COOKIE_SESSAO)?.value ?? "";
    const posicao = Math.floor(original.length / 2);
    armazem.definir(
      NOME_COOKIE_SESSAO,
      original.slice(0, posicao) +
        (original[posicao] === "a" ? "b" : "a") +
        original.slice(posicao + 1),
    );
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(renderizarAdminPage()).rejects.toThrow("redirecionado:/login");
    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
  });

  it("redireciona para o login com cookie expirado", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const armazem = new ArmazemCookiesFake();
    usarArmazem(armazem);
    await iniciarSessaoAdmin(armazem);

    vi.setSystemTime(
      new Date(
        new Date("2026-01-01T00:00:00.000Z").getTime() +
          (DURACAO_SESSAO_SEGUNDOS + 61) * 1000,
      ),
    );

    await expect(renderizarAdminPage()).rejects.toThrow("redirecionado:/login");
    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
  });

  it("redireciona para o login com sessão sem autenticação", async () => {
    const armazem = new ArmazemCookiesFake();
    usarArmazem(armazem);
    await iniciarSessaoAdmin(armazem);

    const sessao = await obterSessaoAdmin(armazem);
    sessao.autenticado = false;
    await sessao.save();

    await expect(renderizarAdminPage()).rejects.toThrow("redirecionado:/login");
    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
  });

  it("falha fechado quando SESSION_SECRET está ausente", async () => {
    vi.stubEnv("SESSION_SECRET", "");

    await expect(renderizarAdminPage()).rejects.toThrow("redirecionado:/login");
    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
  });
});
