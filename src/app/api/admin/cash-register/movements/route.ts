import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { addCashMovement, getOpenCashRegister } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const movementSchema = z.object({
  register_id: z.string().optional(),
  type: z.enum(["supply", "bleed", "expense"]),
  payment_method: z
    .enum(["dinheiro", "credito", "debito", "pix", "outros"])
    .default("dinheiro"),
  amount: z.number().positive("Valor deve ser maior que zero."),
  description: z.string().min(2, "Informe uma descrição.").max(200),
});

export async function POST(request: Request) {
  try {
    const operator = await requireStaff();
    const body = await request.json();
    const parsed = movementSchema.parse(body);

    let registerId = parsed.register_id;
    if (!registerId) {
      const openReg = await getOpenCashRegister();
      if (!openReg) {
        return NextResponse.json(
          { error: "Nenhum caixa aberto no momento." },
          { status: 400 }
        );
      }
      registerId = openReg.id;
    }

    const movement = await addCashMovement(operator, registerId, {
      type: parsed.type,
      payment_method: parsed.payment_method,
      amount: parsed.amount,
      description: parsed.description,
    });
    const openRegister = await getOpenCashRegister();
    return NextResponse.json({ movement, openRegister }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
