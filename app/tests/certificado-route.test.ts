import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../src/app/admin/eventos/[id]/inscricoes/[inscricaoId]/certificado/route";
import { gerarCertificadoPdf } from "../src/lib/certificado-pdf";
import {
  buscarDadosCertificado,
  type DadosCertificado,
} from "../src/lib/certificados";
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

vi.mock("../src/db/client", () => ({
  db: { marca: "banco-mock" },
}));

vi.mock("../src/lib/certificados", () => ({
  buscarDadosCertificado: vi.fn(),
}));

vi.mock("../src/lib/certificado-pdf", () => ({
  gerarCertificadoPdf: vi.fn(),
}));

const SEGREDO_TESTE = "segredo-de-teste-com-mais-de-32-caracteres";
const SENHA_TESTE = "senha-de-teste";

const DADOS: DadosCertificado = {
  eventoId: 1,
  eventoNome: "Semana de Ação e Inovação",
  dataInicio: "2026-11-23",
  dataFim: "2026-11-27",
  cargaHoraria: 20,
  local: "Auditório Araucária",
  responsavelNome: "Coordenação do Curso",
  inscricaoId: 10,
  participanteNome: "Ana Gonçalves",
  instituicao: "IFSul",
  presente: true,
  presenteEm: "2026-12-01T15:30:00.000Z",
  codigoCertificado: `CERT-${"A".repeat(32)}`,
};

const PDF_BYTES = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);

function armazemAtual(): ArmazemCookiesFake {
  return estado.armazem as ArmazemCookiesFake;
}

async function autenticar(): Promise<void> {
  await iniciarSessaoAdmin(armazemAtual());
}

async function executarRota(
  eventoId = "1",
  inscricaoId = "10",
): Promise<Response> {
  return GET(
    new Request(
      `http://localhost/admin/eventos/${eventoId}/inscricoes/${inscricaoId}/certificado`,
    ),
    {
      params: Promise.resolve({ id: eventoId, inscricaoId }),
    },
  );
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SEGREDO_TESTE);
  vi.stubEnv("ADMIN_PASSWORD", SENHA_TESTE);
  vi.clearAllMocks();
  vi.mocked(buscarDadosCertificado).mockReset();
  vi.mocked(gerarCertificadoPdf).mockReset();
  estado.armazem = new ArmazemCookiesFake();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("rota de certificado", () => {
  it("exige sessão administrativa", async () => {
    await expect(executarRota()).rejects.toThrow("redirecionado:/login");

    expect(buscarDadosCertificado).not.toHaveBeenCalled();
    expect(gerarCertificadoPdf).not.toHaveBeenCalled();
  });

  it("rejeita identificadores inválidos", async () => {
    await autenticar();

    for (const [eventoId, inscricaoId] of [
      ["abc", "10"],
      ["1", "abc"],
      ["0", "10"],
      ["1", "0"],
      ["-1", "10"],
      ["1", "-1"],
      ["1.5", "10"],
      ["1", "1.5"],
    ]) {
      const resposta = await executarRota(eventoId, inscricaoId);

      expect(resposta.status).toBe(404);
      expect(await resposta.text()).toBe("Certificado não encontrado.");
    }

    expect(buscarDadosCertificado).not.toHaveBeenCalled();
    expect(gerarCertificadoPdf).not.toHaveBeenCalled();
  });

  it("retorna 404 para inscrição inexistente ou de outro evento", async () => {
    await autenticar();
    vi.mocked(buscarDadosCertificado).mockResolvedValue(undefined);

    const resposta = await executarRota();

    expect(resposta.status).toBe(404);
    expect(await resposta.text()).toBe("Certificado não encontrado.");
    expect(buscarDadosCertificado).toHaveBeenCalledWith(
      expect.anything(),
      1,
      10,
    );
    expect(gerarCertificadoPdf).not.toHaveBeenCalled();
  });

  it("retorna 403 quando a presença não está registrada", async () => {
    await autenticar();
    vi.mocked(buscarDadosCertificado).mockResolvedValue({
      ...DADOS,
      presente: false,
      presenteEm: null,
    });

    const resposta = await executarRota();

    expect(resposta.status).toBe(403);
    expect(await resposta.text()).toContain("presença registrada");
    expect(gerarCertificadoPdf).not.toHaveBeenCalled();
  });

  it("retorna 409 quando o código do certificado está ausente", async () => {
    await autenticar();
    vi.mocked(buscarDadosCertificado).mockResolvedValue({
      ...DADOS,
      codigoCertificado: null,
    });

    const resposta = await executarRota();

    expect(resposta.status).toBe(409);
    expect(await resposta.text()).toContain("código não foi gerado");
    expect(gerarCertificadoPdf).not.toHaveBeenCalled();
  });

  it("entrega o PDF com cabeçalhos de download seguro", async () => {
    await autenticar();
    vi.mocked(buscarDadosCertificado).mockResolvedValue(DADOS);
    vi.mocked(gerarCertificadoPdf).mockResolvedValue(PDF_BYTES);

    const resposta = await executarRota();

    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("application/pdf");
    expect(resposta.headers.get("content-disposition")).toBe(
      'attachment; filename="certificado-1-10.pdf"',
    );
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(resposta.headers.get("x-content-type-options")).toBe("nosniff");
    expect(resposta.headers.get("x-robots-tag")).toBe("noindex");
    expect(new Uint8Array(await resposta.arrayBuffer())).toEqual(PDF_BYTES);
    expect(gerarCertificadoPdf).toHaveBeenCalledWith(DADOS);
  });

  it("retorna 500 quando a consulta falha", async () => {
    await autenticar();
    vi.mocked(buscarDadosCertificado).mockRejectedValue(new Error("falha"));

    const resposta = await executarRota();

    expect(resposta.status).toBe(500);
    expect(await resposta.text()).toBe(
      "Não foi possível carregar os dados do certificado.",
    );
    expect(gerarCertificadoPdf).not.toHaveBeenCalled();
  });

  it("retorna 500 quando a geração do PDF falha", async () => {
    await autenticar();
    vi.mocked(buscarDadosCertificado).mockResolvedValue(DADOS);
    vi.mocked(gerarCertificadoPdf).mockRejectedValue(new Error("falha"));

    const resposta = await executarRota();

    expect(resposta.status).toBe(500);
    expect(await resposta.text()).toBe(
      "Não foi possível gerar o certificado.",
    );
  });
});
