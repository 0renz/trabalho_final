import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  randomBytes: vi.fn(),
}));

vi.mock("node:crypto", () => ({
  randomBytes: estado.randomBytes,
}));

import {
  BYTES_CODIGO_CERTIFICADO,
  gerarCodigoCertificado,
} from "../src/lib/codigos-certificado";

describe("fonte de aleatoriedade do código de certificado", () => {
  beforeEach(() => {
    estado.randomBytes.mockReset();
    estado.randomBytes.mockReturnValue(
      Buffer.from("00".repeat(BYTES_CODIGO_CERTIFICADO), "hex"),
    );
  });

  it("usa randomBytes com 16 bytes criptograficamente seguros", () => {
    const codigo = gerarCodigoCertificado();

    expect(estado.randomBytes).toHaveBeenCalledWith(
      BYTES_CODIGO_CERTIFICADO,
    );
    expect(codigo).toBe(`CERT-${"00".repeat(BYTES_CODIGO_CERTIFICADO)}`);
  });
});
