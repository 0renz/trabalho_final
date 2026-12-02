import { and, eq } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "@/db/schema";
import { eventos, inscricoes } from "@/db/schema";
import {
  normalizarCodigoCertificado,
  PADRAO_CODIGO_CERTIFICADO,
} from "./codigos-certificado";

type Banco = LibSQLDatabase<typeof schema>;

export type DadosCertificado = {
  eventoId: number;
  eventoNome: string;
  dataInicio: string;
  dataFim: string | null;
  cargaHoraria: number;
  local: string | null;
  responsavelNome: string | null;
  inscricaoId: number;
  participanteNome: string;
  instituicao: string | null;
  presente: boolean;
  presenteEm: string | null;
  codigoCertificado: string | null;
};

export type CertificadoPublico = {
  participanteNome: string;
  eventoNome: string;
  dataInicio: string;
  dataFim: string | null;
  cargaHoraria: number;
  codigoCertificado: string;
};

export async function buscarDadosCertificado(
  banco: Banco,
  eventoId: number,
  inscricaoId: number,
): Promise<DadosCertificado | undefined> {
  const [dados] = await banco
    .select({
      eventoId: eventos.id,
      eventoNome: eventos.nome,
      dataInicio: eventos.dataInicio,
      dataFim: eventos.dataFim,
      cargaHoraria: eventos.cargaHoraria,
      local: eventos.local,
      responsavelNome: eventos.responsavelNome,
      inscricaoId: inscricoes.id,
      participanteNome: inscricoes.nome,
      instituicao: inscricoes.instituicao,
      presente: inscricoes.presente,
      presenteEm: inscricoes.presenteEm,
      codigoCertificado: inscricoes.codigoCertificado,
    })
    .from(inscricoes)
    .innerJoin(eventos, eq(inscricoes.eventoId, eventos.id))
    .where(and(eq(eventos.id, eventoId), eq(inscricoes.id, inscricaoId)))
    .limit(1);

  return dados;
}

export async function buscarCertificadoPublicoPorCodigo(
  banco: Banco,
  codigoCertificado: string,
): Promise<CertificadoPublico | undefined> {
  const codigo = normalizarCodigoCertificado(codigoCertificado);

  if (!PADRAO_CODIGO_CERTIFICADO.test(codigo)) {
    return undefined;
  }

  const [certificado] = await banco
    .select({
      participanteNome: inscricoes.nome,
      eventoNome: eventos.nome,
      dataInicio: eventos.dataInicio,
      dataFim: eventos.dataFim,
      cargaHoraria: eventos.cargaHoraria,
      codigoCertificado: inscricoes.codigoCertificado,
    })
    .from(inscricoes)
    .innerJoin(eventos, eq(inscricoes.eventoId, eventos.id))
    .where(
      and(
        eq(inscricoes.codigoCertificado, codigo),
        eq(inscricoes.presente, true),
      ),
    )
    .limit(1);

  if (!certificado) {
    return undefined;
  }

  return {
    ...certificado,
    codigoCertificado: codigo,
  };
}
