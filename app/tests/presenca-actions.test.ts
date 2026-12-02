import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import {
  marcarPresenca,
  removerPresenca,
} from "../src/app/admin/eventos/[id]/inscricoes/actions";
import {
  definirPresenca as definirPresencaNoBanco,
  type Inscricao,
} from "../src/lib/inscricoes";
import { iniciarSessaoAdmin } from "../src/lib/session";
import { ArmazemCookiesFake } from "./helpers/cookie-store";

const estado = vi.hoisted(() => ({
  armazem: undefined as unknown,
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

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("../src/db/client", () => ({
  db: { marca: "banco-mock" },
}));

vi.mock("../src/lib/inscricoes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/inscricoes")>();
  return {
    ...actual,
    definirPresenca: vi.fn(),
  };
});

const SEGREDO_TESTE = "segredo-de-teste-com-mais-de-32-caracteres";
const SENHA_TESTE = "senha-de-teste";
const CAMINHO_PARTICIPANTES = "/admin/eventos/1/inscricoes";

const INSCRICAO: Inscricao = {
  id: 10,
  eventoId: 1,
  nome: "Ana Souza",
  email: "ana@example.com",
  instituicao: "IFSul",
  presente: true,
  presenteEm: "2026-12-01T15:30:00.000Z",
  codigoCertificado: `CERT-${"A".repeat(32)}`,
  criadoEm: "2026-11-30T10:00:00.000Z",
};

function armazemAtual(): ArmazemCookiesFake {
  return estado.armazem as ArmazemCookiesFake;
}

async function autenticar(): Promise<void> {
  await iniciarSessaoAdmin(armazemAtual());
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SEGREDO_TESTE);
  vi.stubEnv("ADMIN_PASSWORD", SENHA_TESTE);
  vi.clearAllMocks();
  vi.mocked(definirPresencaNoBanco).mockReset();
  estado.armazem = new ArmazemCookiesFake();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ações de presença", () => {
  it("exigem sessão para marcar e remover presença", async () => {
    for (const acao of [marcarPresenca, removerPresenca]) {
      await expect(acao(1, 10)).rejects.toThrow("redirecionado:/login");
    }

    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
    expect(definirPresencaNoBanco).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejeita evento inválido", async () => {
    await autenticar();

    for (const eventoId of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(marcarPresenca(eventoId, 10)).rejects.toThrow(
        "redirecionado:/admin?erro=evento-invalido",
      );
    }

    expect(definirPresencaNoBanco).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejeita inscrição inválida", async () => {
    await autenticar();

    for (const inscricaoId of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(marcarPresenca(1, inscricaoId)).rejects.toThrow(
        `redirecionado:${CAMINHO_PARTICIPANTES}?erro=inscricao-invalida`,
      );
    }

    expect(definirPresencaNoBanco).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("marca presença e redireciona com sucesso", async () => {
    await autenticar();
    vi.mocked(definirPresencaNoBanco).mockResolvedValue(INSCRICAO);

    await expect(marcarPresenca(1, 10)).rejects.toThrow(
      `redirecionado:${CAMINHO_PARTICIPANTES}?presenca=atualizada`,
    );

    expect(definirPresencaNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      10,
      true,
    );
    expect(revalidatePath).toHaveBeenCalledWith(CAMINHO_PARTICIPANTES);
  });

  it("remove presença e redireciona com sucesso", async () => {
    await autenticar();
    vi.mocked(definirPresencaNoBanco).mockResolvedValue({
      ...INSCRICAO,
      presente: false,
      presenteEm: null,
    });

    await expect(removerPresenca(1, 10)).rejects.toThrow(
      `redirecionado:${CAMINHO_PARTICIPANTES}?presenca=atualizada`,
    );

    expect(definirPresencaNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      10,
      false,
    );
    expect(revalidatePath).toHaveBeenCalledWith(CAMINHO_PARTICIPANTES);
  });

  it("trata inscrição inexistente ou de outro evento", async () => {
    await autenticar();
    vi.mocked(definirPresencaNoBanco).mockResolvedValue(undefined);

    await expect(marcarPresenca(1, 10)).rejects.toThrow(
      `redirecionado:${CAMINHO_PARTICIPANTES}?erro=inscricao-nao-encontrada`,
    );

    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("redireciona com erro quando a atualização falha", async () => {
    await autenticar();
    vi.mocked(definirPresencaNoBanco).mockRejectedValue(new Error("falha"));

    await expect(removerPresenca(1, 10)).rejects.toThrow(
      `redirecionado:${CAMINHO_PARTICIPANTES}?erro=presenca`,
    );

    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
