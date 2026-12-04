import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import { gerarCertificadoPdf } from "@/lib/certificado-pdf";
import { buscarDadosCertificado } from "@/lib/certificados";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = {
  id: string;
  inscricaoId: string;
};

const CABECALHOS_ERRO = {
  "Cache-Control": "private, no-store",
  "Content-Type": "text/plain; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

function respostaErro(status: number, mensagem: string): Response {
  return new Response(mensagem, {
    status,
    headers: CABECALHOS_ERRO,
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<Params> },
): Promise<Response> {
  await exigirSessaoAdminOuRedirecionar();

  const { id, inscricaoId } = await params;
  const eventoId = Number(id);
  const registroId = Number(inscricaoId);

  if (
    !Number.isSafeInteger(eventoId) ||
    eventoId <= 0 ||
    !Number.isSafeInteger(registroId) ||
    registroId <= 0
  ) {
    return respostaErro(404, "Certificado não encontrado.");
  }

  let dados;

  try {
    dados = await buscarDadosCertificado(db, eventoId, registroId);
  } catch {
    return respostaErro(
      500,
      "Não foi possível carregar os dados do certificado.",
    );
  }

  if (!dados) {
    return respostaErro(404, "Certificado não encontrado.");
  }

  if (!dados.presente) {
    return respostaErro(
      403,
      "O certificado está disponível apenas para participantes com presença registrada.",
    );
  }

  if (!dados.codigoCertificado) {
    return respostaErro(
      409,
      "O certificado não está disponível porque o código não foi gerado.",
    );
  }

  let pdf: Uint8Array;

  try {
    pdf = await gerarCertificadoPdf(dados);
  } catch {
    return respostaErro(500, "Não foi possível gerar o certificado.");
  }

  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="certificado-${eventoId}-${registroId}.pdf"`,
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
