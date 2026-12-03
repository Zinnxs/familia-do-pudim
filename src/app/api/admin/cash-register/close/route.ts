import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { closeCashRegister, getOpenCashRegister } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const closeSchema = z.object({
  register_id: z.string().optional(),
  reported_balance: z.number().min(0, "Valor conferido inválido."),
});

export async function POST(request: Request) {
  try {
    const operator = await requireStaff();
    const body = await request.json();
    const parsed = closeSchema.parse(body);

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

    const register = await closeCashRegister(operator, registerId, {
      reported_balance: parsed.reported_balance,
    });
    return NextResponse.json({ register });
  } catch (err) {
    return handleApiError(err);
  }
}
