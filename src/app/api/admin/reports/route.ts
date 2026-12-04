import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { getManagementReportsSnapshot } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use YYYY-MM-DD).");

function todayIsoSp(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

export async function GET(request: Request) {
  try {
    const operator = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const today = todayIsoSp();
    const defaultFrom = `${today.slice(0, 7)}-01`;

    const from = dateSchema.parse(searchParams.get("from") || defaultFrom);
    const to = dateSchema.parse(searchParams.get("to") || today);

    if (to < from) {
      return NextResponse.json(
        { error: "A data final deve ser igual ou posterior à data inicial." },
        { status: 400 }
      );
    }

    const snapshot = await getManagementReportsSnapshot(operator, {
      from,
      to,
    });
    return NextResponse.json(snapshot);
  } catch (err) {
    return handleApiError(err);
  }
}
