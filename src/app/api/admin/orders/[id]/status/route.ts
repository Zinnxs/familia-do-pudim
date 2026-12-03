import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { updateOrderStatus } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const statusSchema = z.object({
  status: z.enum([
    "aguardando_autorizacao",
    "autorizado",
    "recusado",
    "iniciado",
    "preparando",
    "pronto",
    "em_rota",
    "finalizado",
    "cancelado",
  ]),
  notes: z.string().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const operator = await requireStaff();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = statusSchema.parse(body);
    const order = await updateOrderStatus(operator, id, parsed);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
