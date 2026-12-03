import type { Metadata } from "next";
import Link from "next/link";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import { criarEvento } from "../actions";
import { FormularioEvento } from "../formulario-evento";
import { VALORES_INICIAIS_EVENTO } from "../tipos";

export const metadata: Metadata = {
  title: "Novo evento — Semana Acadêmica",
};

export const dynamic = "force-dynamic";

export default async function NovoEventoPage() {
  await exigirSessaoAdminOuRedirecionar();

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link
        href="/admin"
        className="w-fit text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
      >
        ← Voltar para eventos
      </Link>

      <div className="mt-6">
        <p className="text-sm font-medium text-slate-500">
          Área administrativa
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
          Novo evento
        </h1>
        <p className="mt-2 text-slate-600">
          Preencha os dados abaixo para cadastrar um evento.
        </p>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <FormularioEvento
          acao={criarEvento}
          valoresIniciais={VALORES_INICIAIS_EVENTO}
          textoBotao="Criar evento"
        />
      </section>
    </main>
  );
}
