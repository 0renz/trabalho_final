import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import { listarEventos } from "@/lib/eventos";

export const metadata: Metadata = {
  title: "Eventos — Semana Acadêmica",
};

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function formatarData(data: string | null): string {
  if (!data) {
    return "Data não informada";
  }

  const valor = new Date(`${data}T00:00:00Z`);

  if (Number.isNaN(valor.getTime())) {
    return data;
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "UTC",
  }).format(valor);
}

function formatarPeriodo(dataInicio: string, dataFim: string | null): string {
  if (!dataFim || dataFim === dataInicio) {
    return formatarData(dataInicio);
  }

  return `${formatarData(dataInicio)} a ${formatarData(dataFim)}`;
}

export default async function AdminPage({ searchParams }: Props) {
  await exigirSessaoAdminOuRedirecionar();

  const [parametros, eventos] = await Promise.all([
    searchParams,
    listarEventos(db),
  ]);

  const sucesso = parametros.sucesso;
  const mensagemSucesso =
    sucesso === "criado"
      ? "Evento criado com sucesso."
      : sucesso === "editado"
        ? "Evento atualizado com sucesso."
        : null;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Eventos cadastrados
          </h1>
          <p className="mt-2 text-slate-600">
            Consulte os eventos da Semana Acadêmica e mantenha os dados
            atualizados.
          </p>
        </div>

        <Link
          href="/admin/eventos/novo"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
        >
          Novo evento
        </Link>
      </div>

      {mensagemSucesso ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {mensagemSucesso}
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {eventos.length === 0 ? (
          <div>
            <p className="text-slate-700">Nenhum evento cadastrado ainda.</p>
            <p className="mt-1 text-sm text-slate-500">
              Use o botão “Novo evento” para criar o primeiro.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {eventos.map((evento) => (
              <li
                key={evento.id}
                className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {evento.nome}
                    </p>
                    <span
                      className={
                        evento.publicado
                          ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
                          : "rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200"
                      }
                    >
                      {evento.publicado ? "Publicado" : "Não publicado"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {formatarPeriodo(evento.dataInicio, evento.dataFim)} ·{" "}
                    {evento.cargaHoraria} h
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {evento.local ?? "Local não informado"} ·{" "}
                    {evento.responsavelNome ?? "Responsável não informado"}
                  </p>
                </div>

                <Link
                  href={`/admin/eventos/${evento.id}/editar`}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                  Editar
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-sm">
        <Link
          href="/"
          className="text-slate-500 underline-offset-4 hover:text-slate-700 hover:underline"
        >
          Voltar para o início
        </Link>
      </p>
    </main>
  );
}
