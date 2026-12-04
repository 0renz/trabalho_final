import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import {
  atualizarEvento,
  criarEvento,
  despublicarEvento,
  publicarEvento,
} from "../src/app/admin/eventos/actions";
import {
  atualizarEvento as atualizarEventoNoBanco,
  criarEvento as criarEventoNoBanco,
  definirPublicacaoEvento as definirPublicacaoEventoNoBanco,
  type Evento,
} from "../src/lib/eventos";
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

vi.mock("../src/lib/eventos", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/eventos")>();
  return {
    ...actual,
    criarEvento: vi.fn(),
    atualizarEvento: vi.fn(),
    definirPublicacaoEvento: vi.fn(),
  };
});

const SEGREDO_TESTE = "segredo-de-teste-com-mais-de-32-caracteres";
const SENHA_TESTE = "senha-de-teste";

const DADOS_FORMULARIO = {
  nome: "Semana de Tecnologia",
  dataInicio: "2026-11-23",
  dataFim: "2026-11-27",
  cargaHoraria: "20",
  local: "Auditório principal",
  responsavelNome: "Coordenação do curso",
  descricao: "Palestras e oficinas sobre tecnologia.",
};

const DADOS_NORMALIZADOS = {
  ...DADOS_FORMULARIO,
  cargaHoraria: 20,
};

const EVENTO: Evento = {
  id: 1,
  ...DADOS_NORMALIZADOS,
  publicado: false,
  criadoEm: "2026-11-28T00:00:00.000Z",
};

function armazemAtual(): ArmazemCookiesFake {
  return estado.armazem as ArmazemCookiesFake;
}

async function autenticar(): Promise<void> {
  await iniciarSessaoAdmin(armazemAtual());
}

function criarFormData(
  alteracoes: Record<string, string | undefined> = {},
): FormData {
  const dados = { ...DADOS_FORMULARIO, ...alteracoes };
  const formData = new FormData();

  for (const [campo, valor] of Object.entries(dados)) {
    if (valor !== undefined) {
      formData.set(campo, valor);
    }
  }

  return formData;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SEGREDO_TESTE);
  vi.stubEnv("ADMIN_PASSWORD", SENHA_TESTE);
  vi.clearAllMocks();
  vi.mocked(criarEventoNoBanco).mockReset();
  vi.mocked(atualizarEventoNoBanco).mockReset();
  vi.mocked(definirPublicacaoEventoNoBanco).mockReset();
  estado.armazem = new ArmazemCookiesFake();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ações de eventos", () => {
  it("exige sessão para criar evento", async () => {
    await expect(criarEvento({}, criarFormData())).rejects.toThrow(
      "redirecionado:/login",
    );

    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
    expect(criarEventoNoBanco).not.toHaveBeenCalled();
  });

  it("exige sessão para editar evento", async () => {
    await expect(atualizarEvento(1, {}, criarFormData())).rejects.toThrow(
      "redirecionado:/login",
    );

    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
    expect(atualizarEventoNoBanco).not.toHaveBeenCalled();
  });

  it("cria evento válido e redireciona com mensagem de sucesso", async () => {
    await autenticar();
    vi.mocked(criarEventoNoBanco).mockResolvedValue(EVENTO);

    await expect(criarEvento({}, criarFormData())).rejects.toThrow(
      "redirecionado:/admin?sucesso=criado",
    );

    expect(criarEventoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      DADOS_NORMALIZADOS,
    );
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
    expect(revalidatePath).toHaveBeenCalledWith("/eventos");
  });

  it("retorna erros de campo e não grava evento inválido", async () => {
    await autenticar();

    const resultado = await criarEvento(
      {},
      criarFormData({ dataFim: "2026-11-20" }),
    );

    expect(resultado.errosCampo?.dataFim).toBeDefined();
    expect(criarEventoNoBanco).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("edita evento válido e redireciona com mensagem de sucesso", async () => {
    await autenticar();
    vi.mocked(atualizarEventoNoBanco).mockResolvedValue({
      ...EVENTO,
      id: 42,
      nome: "Semana de Tecnologia Atualizada",
    });

    await expect(
      atualizarEvento(
        42,
        {},
        criarFormData({ nome: "Semana de Tecnologia Atualizada" }),
      ),
    ).rejects.toThrow("redirecionado:/admin?sucesso=editado");

    expect(atualizarEventoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      42,
      {
        ...DADOS_NORMALIZADOS,
        nome: "Semana de Tecnologia Atualizada",
      },
    );
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
    expect(revalidatePath).toHaveBeenCalledWith("/eventos");
  });

  it("trata evento inexistente sem redirecionar", async () => {
    await autenticar();
    vi.mocked(atualizarEventoNoBanco).mockResolvedValue(undefined);

    const resultado = await atualizarEvento(999, {}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Evento não encontrado. Ele pode ter sido removido.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });

  it("rejeita identificador de evento inválido", async () => {
    await autenticar();

    for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const resultado = await atualizarEvento(id, {}, criarFormData());

      expect(resultado).toEqual({ erroGeral: "Evento inválido." });
    }

    expect(atualizarEventoNoBanco).not.toHaveBeenCalled();
  });

  it("retorna erro geral quando a gravação falha", async () => {
    await autenticar();
    vi.mocked(criarEventoNoBanco).mockRejectedValue(new Error("falha"));

    const resultado = await criarEvento({}, criarFormData());

    expect(resultado).toEqual({
      erroGeral: "Não foi possível salvar o evento. Tente novamente.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(estado.redirecionar).not.toHaveBeenCalled();
  });

  it("exige sessão para publicar evento", async () => {
    await expect(publicarEvento(1)).rejects.toThrow("redirecionado:/login");

    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
    expect(definirPublicacaoEventoNoBanco).not.toHaveBeenCalled();
  });

  it("exige sessão para despublicar evento", async () => {
    await expect(despublicarEvento(1)).rejects.toThrow("redirecionado:/login");

    expect(estado.redirecionar).toHaveBeenCalledWith("/login");
    expect(definirPublicacaoEventoNoBanco).not.toHaveBeenCalled();
  });

  it("publica evento e redireciona com mensagem de sucesso", async () => {
    await autenticar();
    vi.mocked(definirPublicacaoEventoNoBanco).mockResolvedValue({
      ...EVENTO,
      publicado: true,
    });

    await expect(publicarEvento(1)).rejects.toThrow(
      "redirecionado:/admin?sucesso=publicado",
    );

    expect(definirPublicacaoEventoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      true,
    );
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
    expect(revalidatePath).toHaveBeenCalledWith("/eventos");
  });

  it("despublica evento e redireciona com mensagem de sucesso", async () => {
    await autenticar();
    vi.mocked(definirPublicacaoEventoNoBanco).mockResolvedValue({
      ...EVENTO,
      publicado: false,
    });

    await expect(despublicarEvento(1)).rejects.toThrow(
      "redirecionado:/admin?sucesso=despublicado",
    );

    expect(definirPublicacaoEventoNoBanco).toHaveBeenCalledWith(
      expect.anything(),
      1,
      false,
    );
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
    expect(revalidatePath).toHaveBeenCalledWith("/eventos");
  });

  it("trata evento inexistente ao alterar publicação", async () => {
    await autenticar();
    vi.mocked(definirPublicacaoEventoNoBanco).mockResolvedValue(undefined);

    for (const acao of [publicarEvento, despublicarEvento]) {
      await expect(acao(999)).rejects.toThrow(
        "redirecionado:/admin?erro=evento-nao-encontrado",
      );
    }

    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejeita identificador inválido ao alterar publicação", async () => {
    await autenticar();

    for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(publicarEvento(id)).rejects.toThrow(
        "redirecionado:/admin?erro=evento-invalido",
      );
    }

    expect(definirPublicacaoEventoNoBanco).not.toHaveBeenCalled();
  });

  it("redireciona com erro quando a alteração de publicação falha", async () => {
    await autenticar();
    vi.mocked(definirPublicacaoEventoNoBanco).mockRejectedValue(
      new Error("falha"),
    );

    await expect(publicarEvento(1)).rejects.toThrow(
      "redirecionado:/admin?erro=publicacao",
    );

    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
