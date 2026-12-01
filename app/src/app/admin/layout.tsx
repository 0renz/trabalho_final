import type { ReactNode } from "react";
import Link from "next/link";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await exigirSessaoAdminOuRedirecionar();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link href="/admin" className="block">
            <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">
              Semana Acadêmica
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Coordenação
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              href="/admin"
              className="text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
            >
              Eventos
            </Link>
            <Link
              href="/eventos"
              className="text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
            >
              Ver página pública
            </Link>
            <Link
              href="/admin/eventos/novo"
              className="rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              Novo evento
            </Link>
            <form method="post" action="/api/auth/logout">
              <button
                type="submit"
                className="text-slate-500 underline-offset-4 hover:text-slate-700 hover:underline"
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
