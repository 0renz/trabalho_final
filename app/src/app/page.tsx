import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader atual="inicio" />

      <main className="mx-auto flex max-w-5xl flex-col gap-12 px-6 py-12 sm:py-16">
        <section className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <p className="inline-flex rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
              Organização de eventos acadêmicos
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              Semana Acadêmica
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
              Consulte a programação, realize sua inscrição nos eventos e
              confirme a autenticidade dos certificados emitidos pela
              coordenação.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/eventos"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
              >
                Ver eventos publicados
              </Link>
              <Link
                href="/certificados"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
              >
                Consultar certificado
              </Link>
            </div>
          </div>

          <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-slate-500">
              Área da coordenação
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Gerencie a Semana Acadêmica
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Cadastre eventos, acompanhe inscrições, registre presença e
              libere certificados em PDF para os participantes.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              Entrar na área administrativa
            </Link>
            <p className="mt-3 text-xs text-slate-500">
              Acesso restrito à coordenação.
            </p>
          </aside>
        </section>

        <section aria-labelledby="recursos-plataforma">
          <div>
            <h2
              id="recursos-plataforma"
              className="text-2xl font-semibold tracking-tight text-slate-900"
            >
              O que você encontra na plataforma
            </h2>
            <p className="mt-2 text-slate-600">
              Recursos para acompanhar a Semana Acadêmica do início ao
              certificado.
            </p>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">
                Eventos publicados
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Confira datas, local, carga horária e responsáveis pelos
                eventos divulgados pela coordenação.
              </p>
              <Link
                href="/eventos"
                className="mt-4 inline-block text-sm font-medium text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
              >
                Ver programação
              </Link>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">Inscrições</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Abra a página de um evento publicado e preencha seus dados para
                participar.
              </p>
              <Link
                href="/eventos"
                className="mt-4 inline-block text-sm font-medium text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
              >
                Encontrar evento
              </Link>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-slate-900">Certificados</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Consulte um certificado pelo código único e confirme a presença
                registrada no evento.
              </p>
              <Link
                href="/certificados"
                className="mt-4 inline-block text-sm font-medium text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
              >
                Consultar autenticidade
              </Link>
            </article>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-6 text-sm text-slate-500">
          <p>Semana Acadêmica · Eventos, inscrições e certificados.</p>
          <Link
            href="/login"
            className="underline-offset-4 hover:text-slate-700 hover:underline"
          >
            Área da coordenação
          </Link>
        </div>
      </footer>
    </div>
  );
}
