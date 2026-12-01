import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        Semana Acadêmica
      </h1>
      <p className="text-slate-600">
        Inscrições, presença e certificados em um só lugar.
      </p>
      <Link
        href="/eventos"
        className="w-fit rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
      >
        Ver eventos publicados
      </Link>
      <p className="w-fit rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        MVP em construção.
      </p>
    </main>
  );
}
