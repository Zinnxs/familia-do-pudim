import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/session";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const first = err.errors[0]?.message ?? "Dados inválidos.";
    return NextResponse.json({ error: first, issues: err.errors }, { status: 400 });
  }
  const message =
    err instanceof Error ? err.message : "Erro interno ao processar requisição.";
  return NextResponse.json({ error: message }, { status: 400 });
}
