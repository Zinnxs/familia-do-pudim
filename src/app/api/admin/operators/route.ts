import { NextResponse } from "next/server";
import { z } from "zod";
import { createOperator, listOperators } from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const createOperatorSchema = z.object({
  full_name: z.string().min(2, "Informe o nome do operador.").max(80),
  email: z.string().email("E-mail inválido."),
  password: z.string().min(6, "A senha deve ter no mínimo 6 caracteres.").max(72),
  role: z.enum(["admin", "operator"]).default("operator"),
});

export async function GET() {
  try {
    await requireAdmin();
    const operators = await listOperators();
    return NextResponse.json({ operators });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = createOperatorSchema.parse(body);
    const operator = await createOperator(parsed);
    return NextResponse.json({ operator }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
