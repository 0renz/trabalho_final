import { randomBytes } from "node:crypto";

export const PREFIXO_CODIGO_CERTIFICADO = "CERT-";
export const BYTES_CODIGO_CERTIFICADO = 16;
export const PADRAO_CODIGO_CERTIFICADO = /^CERT-[0-9A-F]{32}$/;

export function gerarCodigoCertificado(): string {
  const bytes = randomBytes(BYTES_CODIGO_CERTIFICADO);

  return `${PREFIXO_CODIGO_CERTIFICADO}${bytes.toString("hex").toUpperCase()}`;
}

export function normalizarCodigoCertificado(codigo: string): string {
  return codigo.trim().toUpperCase();
}
