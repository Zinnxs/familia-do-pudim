import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/session";
import { RateLimitError } from "@/lib/security/rate-limit";

const INTERNAL_ERROR_PATTERNS = [
  /relation\s+"[^"]+"/i,
  /violates row-level security/i,
  /permission denied for/i,
  /syntax error at or near/i,
  /duplicate key value violates unique constraint/i,
  /pg_catalog|pg_toast|information_schema/i,
  /ENOENT|EROFS|ECONNREFUSED|ETIMEDOUT/i,
];

export function handleApiError(err: unknown) {
  if (err instanceof RateLimitError) {
    return NextResponse.json(
      { error: err.message },
      {
        status: 429,
        headers: {
          "Retry-After": String(err.retryAfterSeconds),
        },
      }
    );
  }
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const first = err.errors[0]?.message ?? "Dados inválidos.";
    return NextResponse.json(
      { error: first, issues: err.errors },
      { status: 400 }
    );
  }

  const rawMessage =
    err instanceof Error ? err.message : "Erro interno ao processar requisição.";

  if (INTERNAL_ERROR_PATTERNS.some((pattern) => pattern.test(rawMessage))) {
    console.error("[API Security/DB Error]", rawMessage);
    return NextResponse.json(
      { error: "Não foi possível concluir a operação no momento." },
      { status: 500 }
    );
  }

  return NextResponse.json({ error: rawMessage }, { status: 400 });
}
