"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import {
  definirPresenca as definirPresencaNoBanco,
  type Inscricao,
} from "@/lib/inscricoes";

function caminhoParticipantes(eventoId: number): string {
  return `/admin/eventos/${eventoId}/inscricoes`;
}

async function alterarPresenca(
  eventoId: number,
  inscricaoId: number,
  presente: boolean,
): Promise<void> {
  await exigirSessaoAdminOuRedirecionar();

  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    redirect("/admin?erro=evento-invalido");
  }

  if (!Number.isSafeInteger(inscricaoId) || inscricaoId <= 0) {
    redirect(`${caminhoParticipantes(eventoId)}?erro=inscricao-invalida`);
  }

  let inscricao: Inscricao | undefined;

  try {
    inscricao = await definirPresencaNoBanco(
      db,
      eventoId,
      inscricaoId,
      presente,
    );
  } catch {
    redirect(`${caminhoParticipantes(eventoId)}?erro=presenca`);
  }

  if (!inscricao) {
    redirect(
      `${caminhoParticipantes(eventoId)}?erro=inscricao-nao-encontrada`,
    );
  }

  revalidatePath(caminhoParticipantes(eventoId));
  redirect(`${caminhoParticipantes(eventoId)}?presenca=atualizada`);
}

export async function marcarPresenca(
  eventoId: number,
  inscricaoId: number,
): Promise<void> {
  await alterarPresenca(eventoId, inscricaoId, true);
}

export async function removerPresenca(
  eventoId: number,
  inscricaoId: number,
): Promise<void> {
  await alterarPresenca(eventoId, inscricaoId, false);
}
