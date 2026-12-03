import type { ReactNode } from "react";
import Link from "next/link";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";

export const dynamic = "force-dynamic";

const CLASSE_LINK_NAV =
  "rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-300";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await exigirSessaoAdminOuRedirecionar();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Link href="/admin" className="block">
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Semana Acadêmica
            </span>
            <span className="block text-lg font-semibold tracking-tight text-slate-900">
              Painel da coordenação
            </span>
          </Link>

          <nav
            aria-label="Navegação administrativa"
            className="flex flex-wrap items-center gap-1"
          >
            <Link href="/admin" className={CLASSE_LINK_NAV}>
              Eventos
            </Link>
            <Link href="/eventos" className={CLASSE_LINK_NAV}>
              Site público
            </Link>
            <Link href="/certificados" className={CLASSE_LINK_NAV}>
              Consulta pública
            </Link>
            <Link
              href="/admin/eventos/novo"
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              Novo evento
            </Link>
            <form method="post" action="/api/auth/logout">
              <button
                type="submit"
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-300"
              >
                Sair
              </button>
            </form>
          </nav>
        </div>
      </header>

      {children}
    </div>
  );
}
