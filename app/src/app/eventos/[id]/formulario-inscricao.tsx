"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import {
  VALORES_INICIAIS_INSCRICAO,
  type CampoInscricao,
  type EstadoFormularioInscricao,
  type ValoresInscricao,
} from "./tipos";

type Props = {
  acao: (
    estadoAnterior: EstadoFormularioInscricao,
    formData: FormData,
  ) => Promise<EstadoFormularioInscricao>;
};

const classeCampo =
  "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200";

export function FormularioInscricao({ acao }: Props) {
  const [estado, acaoFormulario, pendente] = useActionState(acao, {});
  const [valores, setValores] = useState<ValoresInscricao>(
    VALORES_INICIAIS_INSCRICAO,
  );

  function atualizar(campo: CampoInscricao) {
    return (evento: ChangeEvent<HTMLInputElement>): void => {
      const valor = evento.target.value;
      setValores((atuais) => ({ ...atuais, [campo]: valor }));
    };
  }

  function mensagemErro(campo: CampoInscricao): string | undefined {
    return estado?.errosCampo?.[campo]?.[0];
  }

  function propsAcessibilidade(campo: CampoInscricao) {
    const erro = mensagemErro(campo);

    return {
      "aria-invalid": erro ? true : undefined,
      "aria-describedby": erro ? `erro-${campo}` : undefined,
    };
  }

  return (
    <form action={acaoFormulario} className="space-y-5">
      {estado?.erroGeral ? (
        <p
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {estado.erroGeral}
        </p>
      ) : null}

      <div>
        <label
          htmlFor="nome"
          className="block text-sm font-medium text-slate-700"
        >
          Nome completo
        </label>
        <input
          id="nome"
          name="nome"
          type="text"
          autoComplete="name"
          required
          value={valores.nome}
          onChange={atualizar("nome")}
          {...propsAcessibilidade("nome")}
          className={classeCampo}
        />
        {mensagemErro("nome") ? (
          <p id="erro-nome" className="mt-1 text-sm text-red-700">
            {mensagemErro("nome")}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-slate-700"
        >
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={valores.email}
          onChange={atualizar("email")}
          {...propsAcessibilidade("email")}
          className={classeCampo}
        />
        {mensagemErro("email") ? (
          <p id="erro-email" className="mt-1 text-sm text-red-700">
            {mensagemErro("email")}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="instituicao"
          className="block text-sm font-medium text-slate-700"
        >
          Instituição <span className="font-normal text-slate-500">(opcional)</span>
        </label>
        <input
          id="instituicao"
          name="instituicao"
          type="text"
          autoComplete="organization"
          value={valores.instituicao}
          onChange={atualizar("instituicao")}
          {...propsAcessibilidade("instituicao")}
          className={classeCampo}
        />
        {mensagemErro("instituicao") ? (
          <p id="erro-instituicao" className="mt-1 text-sm text-red-700">
            {mensagemErro("instituicao")}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={pendente}
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pendente ? "Enviando..." : "Confirmar inscrição"}
      </button>
    </form>
  );
}
