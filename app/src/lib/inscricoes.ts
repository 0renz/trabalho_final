import { and, asc, eq, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { z } from "zod";
import type * as schema from "@/db/schema";
import { inscricoes } from "@/db/schema";
import { gerarCodigoCertificado } from "./codigos-certificado";

type Banco = LibSQLDatabase<typeof schema>;

export const MAX_TENTATIVAS_CODIGO_CERTIFICADO = 5;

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

export class CodigoCertificadoIndisponivelError extends Error {
  constructor() {
    super("Não foi possível gerar um código de certificado único.");
    this.name = "CodigoCertificadoIndisponivelError";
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
export type ParticipanteDoEvento = Pick<
  Inscricao,
  | "id"
  | "nome"
  | "email"
  | "instituicao"
  | "presente"
  | "presenteEm"
  | "criadoEm"
> & {
  certificadoDisponivel: boolean;
};

function obterCodigo(erro: Error, chave: "code" | "extendedCode") {
  const valor = (erro as Error & Record<string, unknown>)[chave];
  return typeof valor === "string" ? valor : undefined;
}

function obterCadeiaDeErros(erro: unknown): Error[] {
  const cadeia: Error[] = [];
  const vistos = new Set<Error>();
  let atual: unknown = erro;

  while (atual instanceof Error && !vistos.has(atual)) {
    vistos.add(atual);
    cadeia.push(atual);
    atual = (atual as Error & { cause?: unknown }).cause;
  }

  return cadeia;
}

function ehErroDeBanco(erro: Error): boolean {
  const codigo = obterCodigo(erro, "code");
  const codigoEstendido = obterCodigo(erro, "extendedCode");

  return (
    Boolean(codigo) ||
    Boolean(codigoEstendido) ||
    erro.message.toLowerCase().includes("unique constraint failed")
  );
}

function obterErroDeBanco(erro: unknown): Error | undefined {
  return obterCadeiaDeErros(erro).find(ehErroDeBanco);
}

function ehConflitoUnicidade(erro: unknown): boolean {
  const erroDeBanco = obterErroDeBanco(erro);

  if (!erroDeBanco) {
    return false;
  }

  const codigo = obterCodigo(erroDeBanco, "code");
  const codigoEstendido = obterCodigo(erroDeBanco, "extendedCode");
  const mensagem = erroDeBanco.message.toLowerCase();

  return (
    codigo === "SQLITE_CONSTRAINT_UNIQUE" ||
    codigoEstendido === "SQLITE_CONSTRAINT_UNIQUE" ||
    mensagem.includes("unique constraint failed")
  );
}

function ehConflitoInscricaoDuplicada(erro: unknown): boolean {
  const erroDeBanco = obterErroDeBanco(erro);

  if (!erroDeBanco || !ehConflitoUnicidade(erro)) {
    return false;
  }

  const mensagem = erroDeBanco.message.toLowerCase();

  return (
    mensagem.includes("ux_inscricoes_evento_email") ||
    (mensagem.includes("inscricoes.evento_id") &&
      mensagem.includes("lower(email)"))
  );
}

function ehConflitoCodigoCertificado(erro: unknown): boolean {
  const erroDeBanco = obterErroDeBanco(erro);

  return Boolean(
    erroDeBanco &&
      ehConflitoUnicidade(erro) &&
      erroDeBanco.message.toLowerCase().includes("codigo_certificado"),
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

export async function listarInscricoesPorEvento(
  banco: Banco,
  eventoId: number,
): Promise<ParticipanteDoEvento[]> {
  const participantes = await banco
    .select({
      id: inscricoes.id,
      nome: inscricoes.nome,
      email: inscricoes.email,
      instituicao: inscricoes.instituicao,
      presente: inscricoes.presente,
      presenteEm: inscricoes.presenteEm,
      criadoEm: inscricoes.criadoEm,
      certificadoDisponivel: sql<number>`case when ${inscricoes.presente} = 1 and ${inscricoes.codigoCertificado} is not null then 1 else 0 end`,
    })
    .from(inscricoes)
    .where(eq(inscricoes.eventoId, eventoId))
    .orderBy(asc(inscricoes.criadoEm), asc(inscricoes.id));

  return participantes.map((participante) => ({
    ...participante,
    certificadoDisponivel: participante.certificadoDisponivel === 1,
  }));
}

export async function definirPresenca(
  banco: Banco,
  eventoId: number,
  inscricaoId: number,
  presente: boolean,
  agora: Date = new Date(),
): Promise<Inscricao | undefined> {
  const [inscricao] = await banco
    .update(inscricoes)
    .set({
      presente,
      presenteEm: presente ? agora.toISOString() : null,
    })
    .where(
      and(
        eq(inscricoes.id, inscricaoId),
        eq(inscricoes.eventoId, eventoId),
      ),
    )
    .returning();

  return inscricao;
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

  for (
    let tentativa = 0;
    tentativa < MAX_TENTATIVAS_CODIGO_CERTIFICADO;
    tentativa += 1
  ) {
    const codigoCertificado = gerarCodigoCertificado();

    try {
      const [inscricao] = await banco
        .insert(inscricoes)
        .values({
          eventoId,
          nome: dados.nome,
          email,
          instituicao: dados.instituicao,
          codigoCertificado,
        })
        .returning();

      return inscricao;
    } catch (erro) {
      if (ehConflitoInscricaoDuplicada(erro)) {
        throw new InscricaoDuplicadaError();
      }

      if (ehConflitoCodigoCertificado(erro)) {
        continue;
      }

      throw erro;
    }
  }

  throw new CodigoCertificadoIndisponivelError();
}
