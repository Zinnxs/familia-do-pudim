import { NextResponse } from "next/server";
import { z } from "zod";
import { createCategory, listCategories } from "@/lib/data/repository";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const createCategorySchema = z.object({
  name: z.string().min(2, "Informe um nome de categoria com pelo menos 2 letras."),
  active: z.boolean().optional(),
  sort_order: z.number().int().optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");
    if (scope === "admin") {
      await requireStaff();
      const categories = await listCategories(false);
      return NextResponse.json({ categories });
    }
    const categories = await listCategories(true);
    return NextResponse.json({ categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = createCategorySchema.parse(body);
    const category = await createCategory(parsed);
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
