import { describe, expect, it } from "vitest";
import {
  BYTES_CODIGO_CERTIFICADO,
  gerarCodigoCertificado,
  normalizarCodigoCertificado,
  PADRAO_CODIGO_CERTIFICADO,
  PREFIXO_CODIGO_CERTIFICADO,
} from "../src/lib/codigos-certificado";

describe("geração de código de certificado", () => {
  it("gera código não vazio em formato consistente", () => {
    const codigo = gerarCodigoCertificado();

    expect(codigo).not.toBe("");
    expect(codigo).toMatch(PADRAO_CODIGO_CERTIFICADO);
    expect(codigo).toHaveLength(
      PREFIXO_CODIGO_CERTIFICADO.length + BYTES_CODIGO_CERTIFICADO * 2,
    );
  });

  it("gera códigos diferentes em chamadas sucessivas", () => {
    const codigos = new Set(
      Array.from({ length: 200 }, () => gerarCodigoCertificado()),
    );

    expect(codigos.size).toBe(200);
  });

  it("não inclui dados pessoais nem caracteres ambíguos", () => {
    const codigo = gerarCodigoCertificado();

    expect(codigo).not.toContain("@");
    expect(codigo).not.toContain(" ");
    expect(codigo).not.toMatch(/[IOLU]/);
  });
});

describe("normalização de código de certificado", () => {
  it("remove espaços externos e converte para maiúsculas", () => {
    expect(
      normalizarCodigoCertificado(`  cert-${"a".repeat(32)}  `),
    ).toBe(`CERT-${"A".repeat(32)}`);
  });

  it("preserva o formato canônico já gerado", () => {
    const codigo = gerarCodigoCertificado();

    expect(normalizarCodigoCertificado(codigo)).toBe(codigo);
  });
});
