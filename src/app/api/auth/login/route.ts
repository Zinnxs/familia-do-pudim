import { NextResponse } from "next/server";
import { z } from "zod";
import { signInOperator } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe a senha."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);
    const operator = await signInOperator(email, password);
    return NextResponse.json({ operator });
  } catch (err) {
    if (err instanceof Error && err.message.includes("inválidos")) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return handleApiError(err);
  }
}
