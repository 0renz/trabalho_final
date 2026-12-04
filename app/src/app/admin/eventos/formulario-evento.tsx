"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import type { EstadoFormularioEvento, ValoresEvento } from "./tipos";

type Props = {
  acao: (
    estadoAnterior: EstadoFormularioEvento,
    formData: FormData,
  ) => Promise<EstadoFormularioEvento>;
  valoresIniciais: ValoresEvento;
  textoBotao: string;
};

const classeCampo =
  "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200";

export function FormularioEvento({
  acao,
  valoresIniciais,
  textoBotao,
}: Props) {
  const [estado, acaoFormulario, pendente] = useActionState(acao, {});
  const [valores, setValores] = useState(valoresIniciais);

  function atualizar(campo: keyof ValoresEvento) {
    return (
      evento: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ): void => {
      const valor = evento.target.value;
      setValores((atuais) => ({ ...atuais, [campo]: valor }));
    };
  }

  function mensagemErro(campo: keyof ValoresEvento): string | undefined {
    return estado?.errosCampo?.[campo]?.[0];
  }

  function propsAcessibilidade(campo: keyof ValoresEvento) {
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
          Nome
        </label>
        <input
          id="nome"
          name="nome"
          type="text"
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

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="dataInicio"
            className="block text-sm font-medium text-slate-700"
          >
            Data de início
          </label>
          <input
            id="dataInicio"
            name="dataInicio"
            type="date"
            required
            value={valores.dataInicio}
            onChange={atualizar("dataInicio")}
            {...propsAcessibilidade("dataInicio")}
            className={classeCampo}
          />
          {mensagemErro("dataInicio") ? (
            <p id="erro-dataInicio" className="mt-1 text-sm text-red-700">
              {mensagemErro("dataInicio")}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="dataFim"
            className="block text-sm font-medium text-slate-700"
          >
            Data de término
          </label>
          <input
            id="dataFim"
            name="dataFim"
            type="date"
            required
            value={valores.dataFim}
            onChange={atualizar("dataFim")}
            {...propsAcessibilidade("dataFim")}
            className={classeCampo}
          />
          {mensagemErro("dataFim") ? (
            <p id="erro-dataFim" className="mt-1 text-sm text-red-700">
              {mensagemErro("dataFim")}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <label
          htmlFor="cargaHoraria"
          className="block text-sm font-medium text-slate-700"
        >
          Carga horária (horas)
        </label>
        <input
          id="cargaHoraria"
          name="cargaHoraria"
          type="number"
          min={1}
          max={200}
          step={1}
          required
          value={valores.cargaHoraria}
          onChange={atualizar("cargaHoraria")}
          {...propsAcessibilidade("cargaHoraria")}
          className={classeCampo}
        />
        {mensagemErro("cargaHoraria") ? (
          <p id="erro-cargaHoraria" className="mt-1 text-sm text-red-700">
            {mensagemErro("cargaHoraria")}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="local"
          className="block text-sm font-medium text-slate-700"
        >
          Local
        </label>
        <input
          id="local"
          name="local"
          type="text"
          required
          value={valores.local}
          onChange={atualizar("local")}
          {...propsAcessibilidade("local")}
          className={classeCampo}
        />
        {mensagemErro("local") ? (
          <p id="erro-local" className="mt-1 text-sm text-red-700">
            {mensagemErro("local")}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="responsavelNome"
          className="block text-sm font-medium text-slate-700"
        >
          Responsável
        </label>
        <input
          id="responsavelNome"
          name="responsavelNome"
          type="text"
          required
          value={valores.responsavelNome}
          onChange={atualizar("responsavelNome")}
          {...propsAcessibilidade("responsavelNome")}
          className={classeCampo}
        />
        {mensagemErro("responsavelNome") ? (
          <p id="erro-responsavelNome" className="mt-1 text-sm text-red-700">
            {mensagemErro("responsavelNome")}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="descricao"
          className="block text-sm font-medium text-slate-700"
        >
          Descrição
        </label>
        <textarea
          id="descricao"
          name="descricao"
          rows={4}
          required
          value={valores.descricao}
          onChange={atualizar("descricao")}
          {...propsAcessibilidade("descricao")}
          className={classeCampo}
        />
        {mensagemErro("descricao") ? (
          <p id="erro-descricao" className="mt-1 text-sm text-red-700">
            {mensagemErro("descricao")}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pendente}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pendente ? "Salvando..." : textoBotao}
        </button>
        <Link
          href="/admin"
          className="text-sm text-slate-500 underline-offset-4 hover:text-slate-700 hover:underline"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
