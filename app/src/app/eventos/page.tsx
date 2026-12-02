import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { listarEventosPublicados } from "@/lib/eventos";

export const metadata: Metadata = {
  title: "Eventos publicados — Semana Acadêmica",
  description: "Consulte os eventos publicados da Semana Acadêmica.",
};

export const dynamic = "force-dynamic";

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

export default async function EventosPublicosPage() {
  const eventos = await listarEventosPublicados(db);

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

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/certificados"
              className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
            >
              Consultar certificado
            </Link>
            <Link
              href="/"
              className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
            >
              Início
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-10">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Eventos disponíveis
          </h1>
          <p className="mt-2 text-slate-600">
            Confira os eventos publicados pela coordenação da Semana Acadêmica.
          </p>
        </div>

        {eventos.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-slate-700">
              Não há eventos disponíveis no momento.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Volte mais tarde para conferir novas publicações.
            </p>
          </section>
        ) : (
          <ul className="grid gap-4">
            {eventos.map((evento) => (
              <li
                key={evento.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <article>
                  <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                    {evento.nome}
                  </h2>

                  <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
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
                      <dt className="font-medium text-slate-500">
                        Carga horária
                      </dt>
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
                      <dt className="font-medium text-slate-500">
                        Responsável
                      </dt>
                      <dd className="mt-1 text-slate-900">
                        {evento.responsavelNome ??
                          "Responsável não informado"}
                      </dd>
                    </div>
                  </dl>

                  <Link
                    href={`/eventos/${evento.id}`}
                    className="mt-5 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
                  >
                    Ver detalhes e inscrever-se
                  </Link>
                </article>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
