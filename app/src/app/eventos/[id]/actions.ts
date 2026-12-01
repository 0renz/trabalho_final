"use server";

import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { buscarEvento, type Evento } from "@/lib/eventos";
import {
  criarInscricao as criarInscricaoNoBanco,
  InscricaoDuplicadaError,
  MENSAGEM_INSCRICAO_DUPLICADA,
  inscricaoSchema,
} from "@/lib/inscricoes";
import type { EstadoFormularioInscricao } from "./tipos";

function obterDadosInscricao(formData: FormData) {
  return {
    nome: formData.get("nome"),
    email: formData.get("email"),
    instituicao: formData.get("instituicao"),
  };
}

function validarInscricao(formData: FormData) {
  const resultado = inscricaoSchema.safeParse(obterDadosInscricao(formData));

  if (!resultado.success) {
    return {
      sucesso: false as const,
      estado: {
        errosCampo: resultado.error.flatten().fieldErrors,
      } satisfies EstadoFormularioInscricao,
    };
  }

  return { sucesso: true as const, dados: resultado.data };
}

export async function inscreverParticipante(
  eventoId: number,
  _estadoAnterior: EstadoFormularioInscricao,
  formData: FormData,
): Promise<EstadoFormularioInscricao> {
  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    return { erroGeral: "Evento inválido." };
  }

  let evento: Evento | undefined;

  try {
    evento = await buscarEvento(db, eventoId);
  } catch {
    return {
      erroGeral: "Não foi possível carregar o evento. Tente novamente.",
    };
  }

  if (!evento || !evento.publicado) {
    return { erroGeral: "Este evento não está disponível para inscrição." };
  }

  const validacao = validarInscricao(formData);
  if (!validacao.sucesso) {
    return validacao.estado;
  }

  try {
    await criarInscricaoNoBanco(db, evento.id, validacao.dados);
  } catch (erro) {
    if (erro instanceof InscricaoDuplicadaError) {
      return {
        errosCampo: { email: [MENSAGEM_INSCRICAO_DUPLICADA] },
      };
    }

    return {
      erroGeral: "Não foi possível realizar a inscrição. Tente novamente.",
    };
  }

  redirect(`/eventos/${evento.id}?inscricao=sucesso`);
}
