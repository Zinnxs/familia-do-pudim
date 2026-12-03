"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, KeyRound, Loader2, ShieldCheck, UserCheck } from "lucide-react";

interface LoginFormProps {
  localDevMode: boolean;
}

const QUICK_OPERATORS = [
  {
    name: "Ivan",
    roleLabel: "Admin",
    email: "ivan@familiadopudim.com.br",
    isAdmin: true,
  },
  {
    name: "Cintia",
    roleLabel: "Operador",
    email: "cintia@familiadopudim.com.br",
    isAdmin: false,
  },
  {
    name: "Gisele",
    roleLabel: "Operador",
    email: "gisele@familiadopudim.com.br",
    isAdmin: false,
  },
];

export function LoginForm({ localDevMode }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("ivan@familiadopudim.com.br");
  const [password, setPassword] = useState(localDevMode ? "pudim123" : "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Não foi possível entrar.");
        return;
      }
      router.push("/admin/cardapio");
      router.refresh();
    } catch {
      setError("Falha de conexão ao tentar entrar.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitCredentials(email, password);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-7 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <Image
            src="/brand/logo-vertical-transparente.png"
            alt="Família do Pudim — Confeitaria Artesanal"
            width={156}
            height={150}
            className="h-32 w-auto object-contain"
            priority
          />
          <h1 className="mt-4 font-display text-2xl font-bold text-brand-deep">
            Painel Administrativo & PDV
          </h1>
          <p className="mt-1 text-xs text-muted">
            Entre com seu usuário individual de operador ou administrador.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold text-ink"
            >
              E-mail do operador
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@familiadopudim.com.br"
              className="mt-1.5 w-full rounded-xl border border-border bg-bg/40 px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-semibold text-ink"
            >
              Senha
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-border bg-bg/40 px-3.5 py-2.5 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            Entrar no painel
          </button>
        </form>

        {localDevMode && (
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-xs font-medium text-muted">
              Modo local ativo (sem Supabase configurado) — acesso rápido para testes:
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {QUICK_OPERATORS.map((op) => (
                <button
                  key={op.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(op.email);
                    setPassword("pudim123");
                    void submitCredentials(op.email, "pudim123");
                  }}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-border bg-bg px-2 py-2.5 text-center transition-colors hover:border-primary"
                >
                  {op.isAdmin ? (
                    <ShieldCheck className="h-4 w-4 text-accent" />
                  ) : (
                    <UserCheck className="h-4 w-4 text-primary" />
                  )}
                  <span className="text-xs font-semibold text-ink">
                    {op.name}
                  </span>
                  <span className="text-[11px] text-muted">
                    {op.roleLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link
            href="/cardapio"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para o catálogo online
          </Link>
        </div>
      </div>
    </div>
  );
}
