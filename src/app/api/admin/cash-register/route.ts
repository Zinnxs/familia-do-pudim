import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/session";
import { getOpenCashRegister, listCashRegisters } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

export async function GET() {
  try {
    await requireStaff();
    const [openRegister, recentRegisters] = await Promise.all([
      getOpenCashRegister(),
      listCashRegisters(20),
    ]);
    return NextResponse.json({ openRegister, recentRegisters });
  } catch (err) {
    return handleApiError(err);
  }
}
