import { NextResponse } from "next/server";
import { z } from "zod";
import { signInOperator } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    enforceRateLimit({
      key: `login:${ip}:${email.trim().toLowerCase()}`,
      limit: 8,
      windowMs: 10 * 60 * 1000,
      message:
        "Muitas tentativas de login seguidas. Aguarde alguns minutos antes de tentar novamente.",
    });

    const operator = await signInOperator(email, password);
    return NextResponse.json({ operator });
  } catch (err) {
    if (err instanceof Error && err.message.includes("inválidos")) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return handleApiError(err);
  }
}
