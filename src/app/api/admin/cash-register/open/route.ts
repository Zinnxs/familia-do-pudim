import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { openCashRegister } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const openSchema = z.object({
  opening_balance: z.number().min(0, "Saldo inicial inválido."),
  opening_note: z.string().max(300).optional(),
});

export async function POST(request: Request) {
  try {
    const operator = await requireStaff();
    const body = await request.json();
    const parsed = openSchema.parse(body);
    const register = await openCashRegister(operator, parsed);
    return NextResponse.json({ register }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
