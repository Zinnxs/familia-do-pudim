import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteCategory, updateCategory } from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const updateCategorySchema = z.object({
  name: z.string().min(2, "Nome muito curto.").optional(),
  sort_order: z.number().int().optional(),
  active: z.boolean().optional(),
});

const deleteCategorySchema = z.object({
  mode: z.enum(["block", "move", "cascade"]).optional(),
  targetCategoryId: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateCategorySchema.parse(body);
    const category = await updateCategory(id, parsed);
    return NextResponse.json({ category });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    let bodyOptions: z.infer<typeof deleteCategorySchema> = {};

    try {
      const text = await request.text();
      if (text.trim()) {
        bodyOptions = deleteCategorySchema.parse(JSON.parse(text));
      }
    } catch {
      // Optional JSON body
    }

    const modeParam =
      (searchParams.get("mode") as "block" | "move" | "cascade" | null) ??
      bodyOptions.mode;
    const targetParam =
      searchParams.get("targetCategoryId") ?? bodyOptions.targetCategoryId;

    await deleteCategory(id, {
      mode: modeParam,
      targetCategoryId: targetParam,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
