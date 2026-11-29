export type CampoEvento =
  | "nome"
  | "dataInicio"
  | "dataFim"
  | "cargaHoraria"
  | "local"
  | "responsavelNome"
  | "descricao";

export type ValoresEvento = Record<CampoEvento, string>;

export type EstadoFormularioEvento = {
  errosCampo?: Partial<Record<CampoEvento, string[]>>;
  erroGeral?: string;
};

type EventoParaFormulario = {
  nome: string;
  descricao: string | null;
  dataInicio: string;
  dataFim: string | null;
  cargaHoraria: number;
  local: string | null;
  responsavelNome: string | null;
};

export const VALORES_INICIAIS_EVENTO: ValoresEvento = {
  nome: "",
  dataInicio: "",
  dataFim: "",
  cargaHoraria: "",
  local: "",
  responsavelNome: "",
  descricao: "",
};

export function valoresIniciaisDoEvento(
  evento: EventoParaFormulario,
): ValoresEvento {
  return {
    nome: evento.nome,
    dataInicio: evento.dataInicio,
    dataFim: evento.dataFim ?? "",
    cargaHoraria: String(evento.cargaHoraria),
    local: evento.local ?? "",
    responsavelNome: evento.responsavelNome ?? "",
    descricao: evento.descricao ?? "",
  };
}
