import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { exigirSessaoAdminOuRedirecionar } from "@/lib/admin";
import { buscarEvento } from "@/lib/eventos";
import { atualizarEvento } from "../../actions";
import { FormularioEvento } from "../../formulario-evento";
import { valoresIniciaisDoEvento } from "../../tipos";

export const metadata: Metadata = {
  title: "Editar evento — Semana Acadêmica",
};

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EditarEventoPage({ params }: Props) {
  await exigirSessaoAdminOuRedirecionar();

  const { id } = await params;
  const eventoId = Number(id);

  if (!Number.isSafeInteger(eventoId) || eventoId <= 0) {
    notFound();
  }

  const evento = await buscarEvento(db, eventoId);

  if (!evento) {
    notFound();
  }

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
          Editar evento
        </h1>
        <p className="mt-2 text-slate-600">
          Atualize os dados de “{evento.nome}”.
        </p>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <FormularioEvento
          acao={atualizarEvento.bind(null, evento.id)}
          valoresIniciais={valoresIniciaisDoEvento(evento)}
          textoBotao="Salvar alterações"
        />
      </section>
    </main>
  );
}
