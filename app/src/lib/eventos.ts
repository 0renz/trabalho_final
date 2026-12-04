import { asc, eq } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { z } from "zod";
import type * as schema from "@/db/schema";
import { eventos } from "@/db/schema";

type Banco = LibSQLDatabase<typeof schema>;

function textoObrigatorio(mensagem: string) {
  return z.preprocess(
    (valor) => (typeof valor === "string" ? valor.trim() : ""),
    z.string().min(1, mensagem),
  );
}

function dataValida(valor: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);

  if (!partes) {
    return false;
  }

  const ano = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const data = new Date(Date.UTC(ano, mes - 1, dia));

  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

function dataObrigatoria(mensagem: string) {
  return z.preprocess(
    (valor) => (typeof valor === "string" ? valor.trim() : ""),
    z
      .string()
      .min(1, mensagem)
      .refine((valor) => dataValida(valor), {
        message: "Informe uma data válida.",
      }),
  );
}

function cargaHorariaObrigatoria() {
  return z.preprocess(
    (valor) => {
      if (typeof valor === "number" && Number.isFinite(valor)) {
        return valor;
      }

      if (typeof valor !== "string" || valor.trim() === "") {
        return undefined;
      }

      const numero = Number(valor);
      return Number.isFinite(numero) ? numero : undefined;
    },
    z
      .number({ error: "Informe uma carga horária válida." })
      .int("A carga horária deve ser um número inteiro.")
      .min(1, "A carga horária deve ser maior que zero.")
      .max(200, "A carga horária deve ser no máximo 200 horas."),
  );
}

export const eventoSchema = z
  .object({
    nome: textoObrigatorio("Informe o nome do evento."),
    dataInicio: dataObrigatoria("Informe a data de início."),
    dataFim: dataObrigatoria("Informe a data de término."),
    cargaHoraria: cargaHorariaObrigatoria(),
    local: textoObrigatorio("Informe o local do evento."),
    responsavelNome: textoObrigatorio("Informe o responsável pelo evento."),
    descricao: textoObrigatorio("Informe a descrição do evento."),
  })
  .refine((dados) => dados.dataFim >= dados.dataInicio, {
    path: ["dataFim"],
    message: "A data de término deve ser igual ou posterior à data de início.",
  });

export type DadosEvento = z.infer<typeof eventoSchema>;
export type Evento = typeof eventos.$inferSelect;

export async function listarEventos(banco: Banco): Promise<Evento[]> {
  return banco.select().from(eventos).orderBy(asc(eventos.dataInicio));
}

export async function listarEventosPublicados(
  banco: Banco,
): Promise<Evento[]> {
  return banco
    .select()
    .from(eventos)
    .where(eq(eventos.publicado, true))
    .orderBy(asc(eventos.dataInicio), asc(eventos.id));
}

export async function buscarEvento(
  banco: Banco,
  id: number,
): Promise<Evento | undefined> {
  const [evento] = await banco
    .select()
    .from(eventos)
    .where(eq(eventos.id, id))
    .limit(1);

  return evento;
}

export async function criarEvento(
  banco: Banco,
  dados: DadosEvento,
): Promise<Evento> {
  const [evento] = await banco
    .insert(eventos)
    .values({
      nome: dados.nome,
      descricao: dados.descricao,
      dataInicio: dados.dataInicio,
      dataFim: dados.dataFim,
      cargaHoraria: dados.cargaHoraria,
      local: dados.local,
      responsavelNome: dados.responsavelNome,
    })
    .returning();

  return evento;
}

export async function atualizarEvento(
  banco: Banco,
  id: number,
  dados: DadosEvento,
): Promise<Evento | undefined> {
  const [evento] = await banco
    .update(eventos)
    .set({
      nome: dados.nome,
      descricao: dados.descricao,
      dataInicio: dados.dataInicio,
      dataFim: dados.dataFim,
      cargaHoraria: dados.cargaHoraria,
      local: dados.local,
      responsavelNome: dados.responsavelNome,
    })
    .where(eq(eventos.id, id))
    .returning();

  return evento;
}

export async function definirPublicacaoEvento(
  banco: Banco,
  id: number,
  publicado: boolean,
): Promise<Evento | undefined> {
  const [evento] = await banco
    .update(eventos)
    .set({ publicado })
    .where(eq(eventos.id, id))
    .returning();

  return evento;
}
