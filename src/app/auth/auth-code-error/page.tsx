import Link from "next/link";

export default function AuthCodeErrorPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-xl rounded-[2rem] border border-white/10 bg-slate-950/75 p-8 text-center shadow-[0_24px_80px_rgba(2,6,23,0.45)] backdrop-blur">
        <p className="text-sm uppercase tracking-[0.28em] text-slate-400">Supabase Auth</p>
        <h1 className="mt-4 text-3xl font-semibold text-white">Não foi possível validar o link de autenticação.</h1>
        <p className="mt-4 text-base leading-7 text-slate-300">
          O link pode ter expirado, sido reutilizado ou a configuração do fluxo de confirmação ainda não foi aplicada no projeto do Supabase.
        </p>
        <Link
          href="/auth/login"
          className="mt-8 inline-flex rounded-full bg-[linear-gradient(135deg,#6eb5ff_0%,#2563eb_100%)] px-5 py-3 text-sm font-medium text-slate-950 transition hover:brightness-110"
        >
          Voltar para autenticação
        </Link>
      </section>
    </main>
  );
}