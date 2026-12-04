import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { readLocalStore } from "@/lib/data/local-store";
import type { OperatorProfile } from "@/types/database";

const SESSION_COOKIE = "fam_operator_session";
const DEV_FALLBACK_SECRET = "familia-do-pudim-dev-secret-change-in-prod";

function getLocalAuthSecret(): string {
  const configured = process.env.LOCAL_AUTH_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production" && !isSupabaseConfigured()) {
    throw new Error(
      "LOCAL_AUTH_SECRET não configurado para autenticação local em produção."
    );
  }
  return DEV_FALLBACK_SECRET;
}

function signToken(payload: string): string {
  const encoded = Buffer.from(payload, "utf-8").toString("base64url");
  const sig = createHmac("sha256", getLocalAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): string | null {
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = createHmac("sha256", getLocalAuthSecret())
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!timingSafeEqual(sigBuf, expBuf)) return null;
  return Buffer.from(encoded, "base64url").toString("utf-8");
}

export async function getCurrentOperator(): Promise<OperatorProfile | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, active")
      .eq("id", user.id)
      .eq("active", true)
      .eq("archived", false)
      .maybeSingle();

    return (profile as OperatorProfile | null) ?? null;
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  if (!raw) return null;

  const operatorId = verifyToken(raw);
  if (!operatorId) return null;

  const store = await readLocalStore();
  const op = store.operators.find((o) => o.id === operatorId && o.active);
  if (!op) return null;

  return {
    id: op.id,
    full_name: op.full_name,
    email: op.email,
    role: op.role,
    active: op.active,
  };
}

export async function signInOperator(
  email: string,
  password: string
): Promise<OperatorProfile> {
  const normalizedEmail = email.trim().toLowerCase();

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (error || !data.user) {
      throw new Error("E-mail ou senha inválidos.");
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, active")
      .eq("id", data.user.id)
      .eq("active", true)
      .eq("archived", false)
      .single();
    if (!profile) {
      await supabase.auth.signOut();
      throw new Error("Operador sem acesso ativo ao painel.");
    }
    return profile as OperatorProfile;
  }

  const store = await readLocalStore();
  const found = store.operators.find(
    (o) => o.email.toLowerCase() === normalizedEmail && o.active
  );

  if (!found || found.password !== password) {
    throw new Error("E-mail ou senha inválidos.");
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, signToken(found.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });

  return {
    id: found.id,
    full_name: found.full_name,
    email: found.email,
    role: found.role,
    active: found.active,
  };
}

export async function signOutOperator(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
    return;
  }
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function requireStaff(): Promise<OperatorProfile> {
  const op = await getCurrentOperator();
  if (!op) {
    throw new AuthError("Autenticação necessária.", 401);
  }
  return op;
}

export async function requireAdmin(): Promise<OperatorProfile> {
  const op = await requireStaff();
  if (op.role !== "admin") {
    throw new AuthError("Acesso restrito ao perfil Administrador.", 403);
  }
  return op;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
