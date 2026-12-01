import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { buscarEvento } from "@/lib/eventos";
import { inscreverParticipante } from "./actions";
import { FormularioInscricao } from "./formulario-inscricao";

export const metadata: Metadata = {
  title: "Inscrição em evento — Semana Acadêmica",
  description: "Consulte os dados do evento e realize sua inscrição.",
};

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ inscricao?: string | string[] }>;
};

function formatarData(data: string | null): string {
  if (!data) {
    return "Não informado";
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

function formatarCargaHoraria(horas: number): string {
  return `${horas} ${horas === 1 ? "hora" : "horas"}`;
}

export default async function EventoPublicoPage({
  params,
  searchParams,
}: Props) {
  const { id } = await params;
  const eventoId = Number(id);

  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    notFound();
  }

  const evento = await buscarEvento(db, eventoId);

  if (!evento || !evento.publicado) {
    notFound();
  }

  const { inscricao } = await searchParams;
  const inscricaoConfirmada = inscricao === "sucesso";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link href="/eventos" className="block">
            <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">
              Semana Acadêmica
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Eventos publicados
            </span>
          </Link>

          <Link
            href="/"
            className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
          >
            Início
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-10">
        <Link
          href="/eventos"
          className="w-fit text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
        >
          ← Voltar para eventos
        </Link>

        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            {evento.nome}
          </h1>

          {evento.descricao ? (
            <p className="mt-3 text-slate-600">{evento.descricao}</p>
          ) : null}

          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-medium text-slate-500">Início</dt>
              <dd className="mt-1 text-slate-900">
                {formatarData(evento.dataInicio)}
              </dd>
            </div>

            <div>
              <dt className="font-medium text-slate-500">Término</dt>
              <dd className="mt-1 text-slate-900">
                {formatarData(evento.dataFim)}
              </dd>
            </div>

            <div>
              <dt className="font-medium text-slate-500">Carga horária</dt>
              <dd className="mt-1 text-slate-900">
                {formatarCargaHoraria(evento.cargaHoraria)}
              </dd>
            </div>

            <div>
              <dt className="font-medium text-slate-500">Local</dt>
              <dd className="mt-1 text-slate-900">
                {evento.local ?? "Local não informado"}
              </dd>
            </div>

            <div>
              <dt className="font-medium text-slate-500">Responsável</dt>
              <dd className="mt-1 text-slate-900">
                {evento.responsavelNome ?? "Responsável não informado"}
              </dd>
            </div>
          </dl>
        </article>

        <section
          id="inscricao"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Inscrição
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Preencha os dados abaixo para se inscrever neste evento.
          </p>

          {inscricaoConfirmada ? (
            <p
              role="status"
              aria-live="polite"
              className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800"
            >
              Inscrição realizada com sucesso.
            </p>
          ) : null}

          <div className="mt-6">
            <FormularioInscricao
              acao={inscreverParticipante.bind(null, evento.id)}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
