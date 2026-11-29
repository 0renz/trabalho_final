"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import {
  atualizarEvento as atualizarEventoNoBanco,
  criarEvento as criarEventoNoBanco,
  eventoSchema,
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

  revalidatePath("/admin");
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

  revalidatePath("/admin");
  redirect("/admin?sucesso=editado");
}
