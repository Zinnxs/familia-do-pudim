import { NextResponse } from "next/server";
import { getCurrentOperator } from "@/lib/auth/session";

export async function GET() {
  const operator = await getCurrentOperator();
  if (!operator) {
    return NextResponse.json({ operator: null }, { status: 401 });
  }
  return NextResponse.json({ operator });
}
