import { NextResponse } from "next/server";
import { duplicateProduct } from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const product = await duplicateProduct(id);
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
