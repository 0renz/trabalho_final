import { and, eq, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { z } from "zod";
import type * as schema from "@/db/schema";
import { inscricoes } from "@/db/schema";

type Banco = LibSQLDatabase<typeof schema>;

export const LIMITE_NOME_INSCRICAO = 150;
export const LIMITE_EMAIL_INSCRICAO = 254;
export const LIMITE_INSTITUICAO_INSCRICAO = 150;

export const MENSAGEM_INSCRICAO_DUPLICADA =
  "Já existe uma inscrição com este e-mail para este evento.";

export class InscricaoDuplicadaError extends Error {
  constructor() {
    super(MENSAGEM_INSCRICAO_DUPLICADA);
    this.name = "InscricaoDuplicadaError";
  }
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

function textoObrigatorio(
  mensagem: string,
  limite: number,
  mensagemLimite: string,
) {
  return z.preprocess(
    (valor) => (typeof valor === "string" ? valor.trim() : ""),
    z.string().min(1, mensagem).max(limite, mensagemLimite),
  );
}

function emailObrigatorio() {
  return z.preprocess(
    (valor) => (typeof valor === "string" ? normalizarEmail(valor) : ""),
    z
      .string()
      .min(1, "Informe o e-mail do participante.")
      .max(LIMITE_EMAIL_INSCRICAO, "O e-mail deve ter no máximo 254 caracteres.")
      .email("Informe um e-mail válido."),
  );
}

function instituicaoOpcional() {
  return z.preprocess(
    (valor) => {
      if (typeof valor !== "string") {
        return null;
      }

      const normalizado = valor.trim();
      return normalizado === "" ? null : normalizado;
    },
    z
      .string()
      .max(
        LIMITE_INSTITUICAO_INSCRICAO,
        "A instituição deve ter no máximo 150 caracteres.",
      )
      .nullable(),
  );
}

export const inscricaoSchema = z.object({
  nome: textoObrigatorio(
    "Informe o nome do participante.",
    LIMITE_NOME_INSCRICAO,
    "O nome deve ter no máximo 150 caracteres.",
  ),
  email: emailObrigatorio(),
  instituicao: instituicaoOpcional(),
});

export type DadosInscricao = z.infer<typeof inscricaoSchema>;
export type Inscricao = typeof inscricoes.$inferSelect;

function obterCodigo(erro: Error, chave: "code" | "extendedCode") {
  const valor = (erro as Error & Record<string, unknown>)[chave];
  return typeof valor === "string" ? valor : undefined;
}

function ehConflitoInscricaoDuplicada(erro: unknown): boolean {
  if (!(erro instanceof Error)) {
    return false;
  }

  const codigo = obterCodigo(erro, "code");
  const codigoEstendido = obterCodigo(erro, "extendedCode");
  const mensagem = erro.message.toLowerCase();

  return (
    codigo === "SQLITE_CONSTRAINT_UNIQUE" ||
    codigoEstendido === "SQLITE_CONSTRAINT_UNIQUE" ||
    (mensagem.includes("unique constraint failed") &&
      (mensagem.includes("ux_inscricoes_evento_email") ||
        (mensagem.includes("inscricoes.evento_id") &&
          mensagem.includes("lower(email)"))))
  );
}

export async function inscricaoJaExiste(
  banco: Banco,
  eventoId: number,
  email: string,
): Promise<boolean> {
  const [inscricao] = await banco
    .select({ id: inscricoes.id })
    .from(inscricoes)
    .where(
      and(
        eq(inscricoes.eventoId, eventoId),
        sql`lower(${inscricoes.email}) = ${normalizarEmail(email)}`,
      ),
    )
    .limit(1);

  return inscricao !== undefined;
}

export async function criarInscricao(
  banco: Banco,
  eventoId: number,
  dados: DadosInscricao,
): Promise<Inscricao> {
  const email = normalizarEmail(dados.email);

  if (await inscricaoJaExiste(banco, eventoId, email)) {
    throw new InscricaoDuplicadaError();
  }

  try {
    const [inscricao] = await banco
      .insert(inscricoes)
      .values({
        eventoId,
        nome: dados.nome,
        email,
        instituicao: dados.instituicao,
      })
      .returning();

    return inscricao;
  } catch (erro) {
    if (ehConflitoInscricaoDuplicada(erro)) {
      throw new InscricaoDuplicadaError();
    }

    throw erro;
  }
}
