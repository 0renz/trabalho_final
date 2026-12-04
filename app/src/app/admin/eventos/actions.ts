"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import {
  atualizarEvento as atualizarEventoNoBanco,
  criarEvento as criarEventoNoBanco,
  definirPublicacaoEvento as definirPublicacaoEventoNoBanco,
  eventoSchema,
  type Evento,
} from "@/lib/eventos";
import type { EstadoFormularioEvento } from "./tipos";

function obterDadosEvento(formData: FormData) {
  return {
    nome: formData.get("nome"),
    dataInicio: formData.get("dataInicio"),
    dataFim: formData.get("dataFim"),
    cargaHoraria: formData.get("cargaHoraria"),
    local: formData.get("local"),
    responsavelNome: formData.get("responsavelNome"),
    descricao: formData.get("descricao"),
  };
}

function validarEvento(formData: FormData) {
  const resultado = eventoSchema.safeParse(obterDadosEvento(formData));

  if (!resultado.success) {
    return {
      sucesso: false as const,
      estado: {
        errosCampo: resultado.error.flatten().fieldErrors,
      } satisfies EstadoFormularioEvento,
    };
  }

  return { sucesso: true as const, dados: resultado.data };
}

function revalidarListagensDeEventos() {
  revalidatePath("/admin");
  revalidatePath("/eventos");
}

export async function criarEvento(
  _estadoAnterior: EstadoFormularioEvento,
  formData: FormData,
): Promise<EstadoFormularioEvento> {
  await exigirSessaoAdminOuRedirecionar();

  const validacao = validarEvento(formData);
  if (!validacao.sucesso) {
    return validacao.estado;
  }

  try {
    await criarEventoNoBanco(db, validacao.dados);
  } catch {
    return { erroGeral: "Não foi possível salvar o evento. Tente novamente." };
  }

  revalidarListagensDeEventos();
  redirect("/admin?sucesso=criado");
}

export async function atualizarEvento(
  eventoId: number,
  _estadoAnterior: EstadoFormularioEvento,
  formData: FormData,
): Promise<EstadoFormularioEvento> {
  await exigirSessaoAdminOuRedirecionar();

  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    return { erroGeral: "Evento inválido." };
  }

  const validacao = validarEvento(formData);
  if (!validacao.sucesso) {
    return validacao.estado;
  }

  try {
    const evento = await atualizarEventoNoBanco(db, eventoId, validacao.dados);

    if (!evento) {
      return {
        erroGeral: "Evento não encontrado. Ele pode ter sido removido.",
      };
    }
  } catch {
    return { erroGeral: "Não foi possível salvar o evento. Tente novamente." };
  }

  revalidarListagensDeEventos();
  redirect("/admin?sucesso=editado");
}

async function alterarPublicacaoEvento(
  eventoId: number,
  publicado: boolean,
): Promise<void> {
  await exigirSessaoAdminOuRedirecionar();

  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    redirect("/admin?erro=evento-invalido");
  }

  let evento: Evento | undefined;

  try {
    evento = await definirPublicacaoEventoNoBanco(db, eventoId, publicado);
  } catch {
    redirect("/admin?erro=publicacao");
  }

  if (!evento) {
    redirect("/admin?erro=evento-nao-encontrado");
  }

  revalidarListagensDeEventos();
  redirect(
    publicado ? "/admin?sucesso=publicado" : "/admin?sucesso=despublicado",
  );
}

export async function publicarEvento(eventoId: number): Promise<void> {
  await alterarPublicacaoEvento(eventoId, true);
}

export async function despublicarEvento(eventoId: number): Promise<void> {
  await alterarPublicacaoEvento(eventoId, false);
}
