import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { z } from "zod";
import type * as schema from "@/db/schema";
import { inscricoes } from "@/db/schema";

type Banco = LibSQLDatabase<typeof schema>;

function textoObrigatorio(mensagem: string) {
  return z.preprocess(
    (valor) => (typeof valor === "string" ? valor.trim() : ""),
    z.string().min(1, mensagem),
  );
}

function emailObrigatorio() {
  return z.preprocess(
    (valor) => (typeof valor === "string" ? valor.trim() : ""),
    z
      .string()
      .min(1, "Informe o e-mail do participante.")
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
    z.string().nullable(),
  );
}

export const inscricaoSchema = z.object({
  nome: textoObrigatorio("Informe o nome do participante."),
  email: emailObrigatorio(),
  instituicao: instituicaoOpcional(),
});

export type DadosInscricao = z.infer<typeof inscricaoSchema>;
export type Inscricao = typeof inscricoes.$inferSelect;

export async function criarInscricao(
  banco: Banco,
  eventoId: number,
  dados: DadosInscricao,
): Promise<Inscricao> {
  const [inscricao] = await banco
    .insert(inscricoes)
    .values({
      eventoId,
      nome: dados.nome,
      email: dados.email,
      instituicao: dados.instituicao,
    })
    .returning();

  return inscricao;
}
