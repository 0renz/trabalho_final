import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FormularioInscricao } from "../src/app/eventos/[id]/formulario-inscricao";

describe("formulário de inscrição", () => {
  it("renderiza os campos obrigatórios e o botão de envio", () => {
    const html = renderToStaticMarkup(
      createElement(FormularioInscricao, {
        acao: vi.fn(async () => ({})),
      }),
    );

    expect(html).toContain('for="nome"');
    expect(html).toContain("Nome completo");
    expect(html).toContain('for="email"');
    expect(html).toContain("E-mail");
    expect(html).toContain('for="instituicao"');
    expect(html).toContain("Instituição");
    expect(html).toContain('type="email"');
    expect(html).toContain("Confirmar inscrição");
  });

  it("marca nome e e-mail como obrigatórios", () => {
    const html = renderToStaticMarkup(
      createElement(FormularioInscricao, {
        acao: vi.fn(async () => ({})),
      }),
    );

    expect(html).toMatch(/id="nome"[^>]*required/);
    expect(html).toMatch(/id="email"[^>]*required/);
    expect(html).not.toMatch(/id="instituicao"[^>]*required/);
  });
});
