import Link from "next/link";

type SecaoPublica = "inicio" | "eventos" | "certificados" | "coordenacao";

type Props = {
  atual?: SecaoPublica;
};

const CLASSE_BASE =
  "rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-slate-300";

function classeLink(ativo: boolean): string {
  return ativo
    ? `${CLASSE_BASE} bg-slate-100 text-slate-900`
    : `${CLASSE_BASE} text-slate-600 hover:bg-slate-50 hover:text-slate-900`;
}

export function SiteHeader({ atual }: Props) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <Link href="/" className="block">
          <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Semana Acadêmica
          </span>
          <span className="block text-lg font-semibold tracking-tight text-slate-900">
            Eventos e certificados
          </span>
        </Link>

        <nav
          aria-label="Navegação principal"
          className="flex flex-wrap items-center gap-1"
        >
          <Link
            href="/"
            aria-current={atual === "inicio" ? "page" : undefined}
            className={classeLink(atual === "inicio")}
          >
            Início
          </Link>
          <Link
            href="/eventos"
            aria-current={atual === "eventos" ? "page" : undefined}
            className={classeLink(atual === "eventos")}
          >
            Eventos
          </Link>
          <Link
            href="/certificados"
            aria-current={atual === "certificados" ? "page" : undefined}
            className={classeLink(atual === "certificados")}
          >
            Certificados
          </Link>
          <Link
            href="/login"
            aria-current={atual === "coordenacao" ? "page" : undefined}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            Coordenação
          </Link>
        </nav>
      </div>
    </header>
  );
}
