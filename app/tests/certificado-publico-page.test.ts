import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConsultarCertificadoPage, {
  metadata,
} from "../src/app/certificados/page";
import {
  buscarCertificadoPublicoPorCodigo,
  type CertificadoPublico,
} from "../src/lib/certificados";

const estado = vi.hoisted(() => ({
  certificado: undefined as CertificadoPublico | undefined,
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

vi.mock("../src/lib/certificados", () => ({
  buscarCertificadoPublicoPorCodigo: vi.fn(async () => estado.certificado),
}));

const CODIGO = `CERT-${"A".repeat(32)}`;
const MENSAGEM_NEGATIVA =
  "Certificado não encontrado ou indisponível para consulta.";

const CERTIFICADO: CertificadoPublico = {
  participanteNome: "Ana Gonçalves",
  eventoNome: "Semana de Ação e Inovação",
  dataInicio: "2026-11-23",
  dataFim: "2026-11-27",
  cargaHoraria: 20,
  codigoCertificado: CODIGO,
};

async function renderizarPagina(
  codigo?: string | string[],
): Promise<string> {
  const searchParams = codigo === undefined ? {} : { codigo };

  return renderToStaticMarkup(
    await ConsultarCertificadoPage({
      searchParams: Promise.resolve(searchParams),
    }),
  );
}

beforeEach(() => {
  estado.certificado = undefined;
  vi.mocked(buscarCertificadoPublicoPorCodigo).mockClear();
});

describe("página pública de consulta de certificado", () => {
  it("exibe formulário GET vazio sem consultar o banco", async () => {
    const html = await renderizarPagina();

    expect(html).toContain('action="/certificados"');
    expect(html).toContain('method="get"');
    expect(html).toContain('name="codigo"');
    expect(html).toContain('required=""');
    expect(html).toContain('maxLength="37"');
    expect(html).toContain("Código do certificado");
    expect(html).toContain("Consultar");
    expect(html).not.toContain("Certificado válido");
    expect(html).not.toContain(MENSAGEM_NEGATIVA);
    expect(buscarCertificadoPublicoPorCodigo).not.toHaveBeenCalled();
  });

  it("consulta e exibe os dados de um certificado válido", async () => {
    estado.certificado = CERTIFICADO;

    const html = await renderizarPagina(CODIGO.toLowerCase());

    expect(buscarCertificadoPublicoPorCodigo).toHaveBeenCalledWith(
      expect.anything(),
      CODIGO,
    );
    expect(html).toContain("Certificado válido");
    expect(html).toContain("Certificado autêntico");
    expect(html).toContain("A presença do participante está registrada");
    expect(html).toContain("Ana Gonçalves");
    expect(html).toContain("Semana de Ação e Inovação");
    expect(html).toContain("23/11/2026 a 27/11/2026");
    expect(html).toContain("20 horas");
    expect(html).toContain(CODIGO);
    expect(html).not.toContain(MENSAGEM_NEGATIVA);
  });

  it("não expõe dados pessoais ou administrativos desnecessários", async () => {
    estado.certificado = CERTIFICADO;

    const html = await renderizarPagina(CODIGO);

    expect(html).not.toContain("ana@example.com");
    expect(html).not.toContain("IFSul");
    expect(html).not.toContain("E-mail");
    expect(html).not.toContain("Instituição");
    expect(html).not.toContain('href="/admin');
    expect(html).not.toContain("Baixar certificado");
    expect(html).not.toContain("download");
  });

  it("exibe mensagem genérica para formato inválido sem consultar o banco", async () => {
    const html = await renderizarPagina("CERT-123");

    expect(html).toContain(MENSAGEM_NEGATIVA);
    expect(html).not.toContain("Certificado válido");
    expect(buscarCertificadoPublicoPorCodigo).not.toHaveBeenCalled();
  });

  it("exibe a mesma mensagem para código inexistente ou sem presença", async () => {
    const inexistente = await renderizarPagina(CODIGO);

    expect(inexistente).toContain(MENSAGEM_NEGATIVA);
    expect(inexistente).not.toContain("Certificado válido");

    estado.certificado = undefined;
    const semPresenca = await renderizarPagina(CODIGO);

    expect(semPresenca).toContain(MENSAGEM_NEGATIVA);
    expect(semPresenca).not.toContain("Certificado válido");
    expect(buscarCertificadoPublicoPorCodigo).toHaveBeenCalledTimes(2);
  });

  it("exibe mensagem genérica para código vazio na URL", async () => {
    const html = await renderizarPagina("");

    expect(html).toContain(MENSAGEM_NEGATIVA);
    expect(buscarCertificadoPublicoPorCodigo).not.toHaveBeenCalled();
  });

  it("rejeita parâmetro repetido sem consultar o banco", async () => {
    const html = await renderizarPagina([CODIGO, CODIGO]);

    expect(html).toContain(MENSAGEM_NEGATIVA);
    expect(buscarCertificadoPublicoPorCodigo).not.toHaveBeenCalled();
  });

  it("não lê cookies nem exige sessão administrativa", async () => {
    estado.certificado = CERTIFICADO;

    const html = await renderizarPagina(CODIGO);

    expect(html).toContain("Certificado válido");
    expect(html).toContain('href="/login"');
    expect(html).toContain("Coordenação");
    expect(html).toContain('href="/eventos"');
    expect(html).toContain('href="/"');
  });

  it("configura metadados noindex e nofollow", () => {
    expect(metadata.robots).toEqual({
      index: false,
      follow: false,
    });
  });
});
