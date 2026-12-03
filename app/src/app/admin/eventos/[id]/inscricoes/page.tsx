import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import { buscarEvento } from "@/lib/eventos";
import { listarInscricoesPorEvento } from "@/lib/inscricoes";
import { BotaoAcaoEvento } from "../../botao-acao-evento";
import { marcarPresenca, removerPresenca } from "./actions";

export const metadata: Metadata = {
  title: "Participantes do evento — Semana Acadêmica",
};

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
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

function formatarDataHora(data: string): string {
  const valor = new Date(data);

  if (Number.isNaN(valor.getTime())) {
    return data;
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(valor);
}

function formatarQuantidade(total: number): string {
  if (total === 0) {
    return "Nenhum participante inscrito";
  }

  return `${total} ${total === 1 ? "participante inscrito" : "participantes inscritos"}`;
}

function obterMensagemSucesso(
  presenca: string | string[] | undefined,
): string | null {
  return presenca === "atualizada"
    ? "Presença atualizada com sucesso."
    : null;
}

function obterMensagemErro(erro: string | string[] | undefined): string | null {
  if (typeof erro !== "string") {
    return null;
  }

  switch (erro) {
    case "presenca":
      return "Não foi possível atualizar a presença. Tente novamente.";
    case "inscricao-nao-encontrada":
      return "Inscrição não encontrada. Atualize a página e tente novamente.";
    case "inscricao-invalida":
      return "Inscrição inválida.";
    default:
      return null;
  }
}

export default async function ParticipantesDoEventoPage({
  params,
  searchParams,
}: Props) {
  await exigirSessaoAdminOuRedirecionar();

  const [{ id }, parametros] = await Promise.all([params, searchParams]);
  const eventoId = Number(id);

  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    notFound();
  }

  const evento = await buscarEvento(db, eventoId);

  if (!evento) {
    notFound();
  }

  const participantes = await listarInscricoesPorEvento(db, evento.id);
  const mensagemSucesso = obterMensagemSucesso(parametros.presenca);
  const mensagemErro = obterMensagemErro(parametros.erro);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <Link
        href="/admin"
        className="w-fit text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
      >
        ← Voltar para eventos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">
            Área administrativa
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            Participantes do evento
          </h1>
          <p className="mt-2 text-lg font-medium text-slate-800">
            {evento.nome}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {formatarPeriodo(evento.dataInicio, evento.dataFim)} ·{" "}
            {evento.cargaHoraria} h
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={
              evento.publicado
                ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
                : "rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200"
            }
          >
            {evento.publicado ? "Publicado" : "Não publicado"}
          </span>
          <Link
            href={`/admin/eventos/${evento.id}/editar`}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
          >
            Editar evento
          </Link>
          {evento.publicado ? (
            <Link
              href={`/eventos/${evento.id}`}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
            >
              Ver página pública
            </Link>
          ) : null}
        </div>
      </div>

      {mensagemErro ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {mensagemErro}
        </p>
      ) : null}

      {mensagemSucesso ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {mensagemSucesso}
        </p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm leading-relaxed text-slate-600">
          As inscrições são realizadas pela página pública do evento. Marque a
          presença de um participante para liberar o download do PDF do
          certificado. A consulta pública usa o código único gerado para o
          certificado.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Inscrições
          </h2>
          <p className="text-sm text-slate-600">
            {formatarQuantidade(participantes.length)}
          </p>
        </div>

        {participantes.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <p className="font-medium text-slate-700">
              Este evento ainda não possui inscrições.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Os participantes aparecerão aqui após a inscrição pública.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link
                href={`/admin/eventos/${evento.id}/editar`}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
              >
                Editar evento
              </Link>
              {evento.publicado ? (
                <Link
                  href={`/eventos/${evento.id}`}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                  Abrir página de inscrição
                </Link>
              ) : (
                <Link
                  href="/admin"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                  Ir para publicação
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <caption className="sr-only">
                Participantes inscritos em {evento.nome}
              </caption>
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-3 py-3 font-medium">
                    Nome
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    E-mail
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Instituição
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Data de inscrição
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Presença
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {participantes.map((participante) => (
                  <tr key={participante.id} className="text-slate-700">
                    <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                      {participante.nome}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {participante.email}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {participante.instituicao ?? "Não informada"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {formatarDataHora(participante.criadoEm)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={
                          participante.presente
                            ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
                            : "rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200"
                        }
                      >
                        {participante.presente ? "Presente" : "Não registrada"}
                      </span>
                      {participante.presente && participante.presenteEm ? (
                        <p className="mt-1 text-xs text-slate-500">
                          {formatarDataHora(participante.presenteEm)}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <form
                          action={
                            participante.presente
                              ? removerPresenca.bind(
                                  null,
                                  evento.id,
                                  participante.id,
                                )
                              : marcarPresenca.bind(
                                  null,
                                  evento.id,
                                  participante.id,
                                )
                          }
                          className="inline-flex"
                        >
                          <BotaoAcaoEvento
                            pendente={
                              participante.presente
                                ? "Removendo..."
                                : "Marcando..."
                            }
                            ariaLabel={`${participante.presente ? "Remover" : "Marcar"} presença de ${participante.nome}`}
                            className={
                              participante.presente
                                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 focus:ring-amber-200"
                                : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 focus:ring-emerald-200"
                            }
                          >
                            {participante.presente
                              ? "Remover presença"
                              : "Marcar presença"}
                          </BotaoAcaoEvento>
                        </form>

                        {participante.presente &&
                        participante.certificadoDisponivel ? (
                          <a
                            href={`/admin/eventos/${evento.id}/inscricoes/${participante.id}/certificado`}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                          >
                            Baixar certificado
                          </a>
                        ) : participante.presente ? (
                          <span className="text-xs text-slate-500">
                            Código indisponível
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
