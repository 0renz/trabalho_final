import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { buscarCertificadoPublicoPorCodigo } from "@/lib/certificados";
import {
  normalizarCodigoCertificado,
  PADRAO_CODIGO_CERTIFICADO,
} from "@/lib/codigos-certificado";

export const metadata: Metadata = {
  title: "Consultar certificado — Semana Acadêmica",
  description:
    "Consulte a autenticidade de um certificado pelo código único.",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ codigo?: string | string[] }>;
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

function formatarPeriodo(dataInicio: string, dataFim: string | null): string {
  if (!dataFim || dataFim === dataInicio) {
    return formatarData(dataInicio);
  }

  return `${formatarData(dataInicio)} a ${formatarData(dataFim)}`;
}

function formatarCargaHoraria(horas: number): string {
  return `${horas} ${horas === 1 ? "hora" : "horas"}`;
}

export default async function ConsultarCertificadoPage({
  searchParams,
}: Props) {
  const { codigo: codigoParam } = await searchParams;
  const codigoConsultado =
    typeof codigoParam === "string"
      ? normalizarCodigoCertificado(codigoParam)
      : "";
  const formatoValido = PADRAO_CODIGO_CERTIFICADO.test(codigoConsultado);
  const certificado = formatoValido
    ? await buscarCertificadoPublicoPorCodigo(db, codigoConsultado)
    : undefined;
  const consultaRealizada = codigoParam !== undefined;
  const mensagemNegativa =
    consultaRealizada && !certificado
      ? "Certificado não encontrado ou indisponível para consulta."
      : null;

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
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Consultar certificado
          </h1>
          <p className="mt-2 text-slate-600">
            Informe o código único presente no certificado para confirmar sua
            autenticidade.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <form
            action="/certificados"
            method="get"
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="codigo"
                className="block text-sm font-medium text-slate-700"
              >
                Código do certificado
              </label>
              <input
                id="codigo"
                name="codigo"
                type="text"
                required
                maxLength={37}
                defaultValue={codigoConsultado}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="codigo-ajuda"
                placeholder="CERT-00000000000000000000000000000000"
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
              <p id="codigo-ajuda" className="mt-2 text-xs text-slate-500">
                Formato: CERT- seguido de 32 caracteres hexadecimais.
              </p>
            </div>

            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              Consultar
            </button>
          </form>

          {mensagemNegativa ? (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              {mensagemNegativa}
            </p>
          ) : null}
        </section>

        {certificado ? (
          <section
            aria-labelledby="resultado-certificado"
            className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm"
          >
            <p className="text-sm font-medium text-emerald-700">
              Certificado válido
            </p>
            <h2
              id="resultado-certificado"
              className="mt-2 text-2xl font-semibold tracking-tight text-slate-900"
            >
              Certificado autêntico
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              A presença do participante está registrada para este evento.
            </p>

            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium text-slate-500">Participante</dt>
                <dd className="mt-1 text-slate-900">
                  {certificado.participanteNome}
                </dd>
              </div>

              <div>
                <dt className="font-medium text-slate-500">Evento</dt>
                <dd className="mt-1 text-slate-900">
                  {certificado.eventoNome}
                </dd>
              </div>

              <div>
                <dt className="font-medium text-slate-500">Período</dt>
                <dd className="mt-1 text-slate-900">
                  {formatarPeriodo(
                    certificado.dataInicio,
                    certificado.dataFim,
                  )}
                </dd>
              </div>

              <div>
                <dt className="font-medium text-slate-500">Carga horária</dt>
                <dd className="mt-1 text-slate-900">
                  {formatarCargaHoraria(certificado.cargaHoraria)}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="font-medium text-slate-500">
                  Código do certificado
                </dt>
                <dd className="mt-1 break-all font-mono text-slate-900">
                  {certificado.codigoCertificado}
                </dd>
              </div>
            </dl>
          </section>
        ) : null}

        <Link
          href="/eventos"
          className="w-fit text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
        >
          ← Voltar para eventos
        </Link>
      </main>
    </div>
  );
}
