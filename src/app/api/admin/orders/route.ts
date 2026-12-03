import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/session";
import { listAdminOrders } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(request: Request) {
  try {
    const operator = await requireStaff();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") ?? "all";
    const origin = searchParams.get("origin") ?? "all";
    const q = searchParams.get("q") ?? "";
    const limitParam = Number(searchParams.get("limit") ?? "150");

    const orders = await listAdminOrders(operator, {
      status,
      origin,
      q,
      limit: Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 150,
    });

    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}
