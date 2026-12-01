export type CampoInscricao = "nome" | "email" | "instituicao";

export type ValoresInscricao = Record<CampoInscricao, string>;

export type EstadoFormularioInscricao = {
  errosCampo?: Partial<Record<CampoInscricao, string[]>>;
  erroGeral?: string;
};

export const VALORES_INICIAIS_INSCRICAO: ValoresInscricao = {
  nome: "",
  email: "",
  instituicao: "",
};
