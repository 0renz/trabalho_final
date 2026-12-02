import { and, eq } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "@/db/schema";
import { eventos, inscricoes } from "@/db/schema";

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
