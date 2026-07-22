"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

type Feedback = {
  tone: "error" | "info";
  text: string;
};

const isSupabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

export function AuthScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingSession, setLoadingSession] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (searchParams.get("reason") === "idle") {
      setFeedback({
        tone: "info",
        text: "Sua sessão expirou por inatividade. Faça login novamente.",
      });
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoadingSession(false);
      return;
    }

    const supabase = createClient();

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          setFeedback({ tone: "error", text: error.message });
          return;
        }

        if (data.session) {
          router.replace("/dashboard");
        }
      })
      .finally(() => setLoadingSession(false));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession) {
        router.replace("/dashboard");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isSupabaseConfigured) {
      setFeedback({
        tone: "error",
        text: "Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY antes de autenticar.",
      });
      return;
    }

    const supabase = createClient();

    setBusy(true);
    setFeedback(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        throw error;
      }

      if (data.session) {
        router.replace("/dashboard");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível concluir a autenticação.";
      setFeedback({ tone: "error", text: message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6 lg:px-8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.22),_transparent_34%),radial-gradient(circle_at_bottom_right,_rgba(37,99,235,0.18),_transparent_30%)]" />
      <section className="relative w-full max-w-md rounded-[2rem] border border-white/10 bg-slate-950/72 p-6 shadow-[0_24px_80px_rgba(2,6,23,0.5)] backdrop-blur xl:p-8">
        <div>
          <p className="text-sm uppercase tracking-[0.25em] text-slate-400">Gabriel Dashboard</p>
          <h1 className="mt-3 text-3xl font-semibold text-white">Acesse sua conta</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            Entre com email e senha para continuar.
          </p>
        </div>

        {loadingSession ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
            Verificando sessão...
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <label className="block">
            <span className="mb-2 block text-sm text-slate-300">Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@empresa.com"
              autoComplete="email"
              disabled={busy || !isSupabaseConfigured}
              required
              className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400 focus:bg-white/8"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-slate-300">Senha</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Sua senha"
              autoComplete="current-password"
              minLength={6}
              disabled={busy || !isSupabaseConfigured}
              required
              className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400 focus:bg-white/8"
            />
          </label>

          <button
            type="submit"
            disabled={busy || !isSupabaseConfigured}
            className="flex w-full items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#6eb5ff_0%,#2563eb_100%)] px-4 py-3 font-medium text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Processando..." : "Entrar"}
          </button>
        </form>

        {feedback ? (
          <div
            className={`mt-5 rounded-2xl border px-4 py-3 text-sm ${
              feedback.tone === "error"
                ? "border-rose-400/30 bg-rose-500/10 text-rose-100"
                : "border-sky-400/30 bg-sky-500/10 text-sky-100"
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {!isSupabaseConfigured ? (
          <div className="mt-5 rounded-2xl border border-amber-300/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            Configure o Supabase no ambiente para habilitar o login.
          </div>
        ) : null}
      </section>
    </main>
  );
}