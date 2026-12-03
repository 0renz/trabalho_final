import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import { listarEventos } from "@/lib/eventos";
import { despublicarEvento, publicarEvento } from "./eventos/actions";
import { BotaoAcaoEvento } from "./eventos/botao-acao-evento";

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

function obterMensagemSucesso(
  sucesso: string | string[] | undefined,
): string | null {
  if (typeof sucesso !== "string") {
    return null;
  }

  switch (sucesso) {
    case "criado":
      return "Evento criado com sucesso.";
    case "editado":
      return "Evento atualizado com sucesso.";
    case "publicado":
      return "Evento publicado com sucesso.";
    case "despublicado":
      return "Evento despublicado com sucesso.";
    default:
      return null;
  }
}

function obterMensagemErro(erro: string | string[] | undefined): string | null {
  if (typeof erro !== "string") {
    return null;
  }

  switch (erro) {
    case "evento-invalido":
      return "Evento inválido.";
    case "evento-nao-encontrado":
      return "Evento não encontrado. Ele pode ter sido removido.";
    case "publicacao":
      return "Não foi possível alterar a publicação do evento. Tente novamente.";
    default:
      return null;
  }
}

export default async function AdminPage({ searchParams }: Props) {
  await exigirSessaoAdminOuRedirecionar();

  const [parametros, eventos] = await Promise.all([
    searchParams,
    listarEventos(db),
  ]);

  const mensagemSucesso = obterMensagemSucesso(parametros.sucesso);
  const mensagemErro = obterMensagemErro(parametros.erro);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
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

      <section
        aria-labelledby="orientacoes-painel"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2
          id="orientacoes-painel"
          className="text-sm font-semibold text-slate-900"
        >
          Como gerenciar a Semana Acadêmica
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Cadastre ou edite os eventos e use <strong>Publicar</strong> para
          exibi-los no site. Em <strong>Participantes</strong>, acompanhe as
          inscrições, registre presença e libere o certificado em PDF.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/admin/eventos/novo"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
          >
            Criar evento
          </Link>
          <Link
            href="/eventos"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
          >
            Ver site público
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {eventos.length === 0 ? (
          <div>
            <p className="font-medium text-slate-700">
              Você ainda não cadastrou eventos.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Crie o primeiro evento para começar a organizar a programação.
            </p>
            <Link
              href="/admin/eventos/novo"
              className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              Criar primeiro evento
            </Link>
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

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/eventos/${evento.id}/inscricoes`}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  >
                    Participantes
                  </Link>

                  <Link
                    href={`/admin/eventos/${evento.id}/editar`}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  >
                    Editar
                  </Link>

                  {evento.publicado ? (
                    <Link
                      href={`/eventos/${evento.id}`}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-200"
                    >
                      Ver página
                    </Link>
                  ) : null}

                  <form
                    action={
                      evento.publicado
                        ? despublicarEvento.bind(null, evento.id)
                        : publicarEvento.bind(null, evento.id)
                    }
                    className="inline-flex"
                  >
                    <BotaoAcaoEvento
                      pendente={
                        evento.publicado
                          ? "Despublicando..."
                          : "Publicando..."
                      }
                      ariaLabel={`${evento.publicado ? "Despublicar" : "Publicar"} ${evento.nome}`}
                      className={
                        evento.publicado
                          ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 focus:ring-amber-200"
                          : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 focus:ring-emerald-200"
                      }
                    >
                      {evento.publicado ? "Despublicar" : "Publicar"}
                    </BotaoAcaoEvento>
                  </form>
                </div>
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
