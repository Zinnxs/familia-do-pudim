import { NextResponse } from "next/server";
import { z } from "zod";
import { removeOperator, updateOperator } from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const updateOperatorSchema = z.object({
  full_name: z.string().min(2, "Informe o nome do operador.").max(80),
  email: z.string().email("E-mail inválido."),
  role: z.enum(["admin", "operator"]),
  active: z.boolean(),
  new_password: z
    .string()
    .max(72)
    .optional()
    .refine((v) => !v || v.trim() === "" || v.trim().length >= 6, {
      message: "A nova senha deve ter no mínimo 6 caracteres.",
    }),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateOperatorSchema.parse(body);
    const operator = await updateOperator(admin.id, id, parsed);
    return NextResponse.json({ operator });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    await removeOperator(admin.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
