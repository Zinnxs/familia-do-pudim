import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteProduct,
  toggleProductStatus,
  updateProduct,
} from "@/lib/data/repository";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const toggleOnlySchema = z
  .object({
    is_active: z.boolean(),
  })
  .strict();

const addonItemSchema = z.object({
  id: z.string().optional(),
  group_id: z.string().optional(),
  name: z.string().min(1),
  price: z.number().min(0),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(1),
});

const addonGroupSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  min_select: z.number().int().min(0).default(0),
  max_select: z.number().int().min(1).default(1),
  required: z.boolean().default(false),
  sort_order: z.number().int().default(1),
  items: z.array(addonItemSchema).default([]),
});

const fullUpdateSchema = z.object({
  category_id: z.string().min(1).optional(),
  pdv_code: z.string().optional(),
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  image_url: z.string().optional(),
  unit: z.enum(["UN", "KG", "L"]).optional(),
  cost_price: z.number().min(0).optional(),
  sale_price: z.number().min(0).optional(),
  is_active: z.boolean().optional(),
  show_in_pdv: z.boolean().optional(),
  show_online: z.boolean().optional(),
  allow_scheduling: z.boolean().optional(),
  ncm: z.string().optional(),
  cfop: z.string().optional(),
  csosn: z.string().optional(),
  cest: z.string().optional(),
  sort_order: z.number().int().optional(),
  addon_groups: z.array(addonGroupSchema).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const keys = Object.keys(body);
    if (keys.length === 1 && keys[0] === "is_active") {
      await requireStaff();
      const { is_active } = toggleOnlySchema.parse(body);
      const product = await toggleProductStatus(id, is_active);
      return NextResponse.json({ product });
    }

    await requireAdmin();
    const parsed = fullUpdateSchema.parse(body);
    const product = await updateProduct(id, {
      ...parsed,
      addon_groups: parsed.addon_groups?.map((g, idx) => ({
        id: g.id ?? `ag-upd-${idx}`,
        name: g.name,
        min_select: g.min_select,
        max_select: g.max_select,
        required: g.required,
        sort_order: g.sort_order,
        items: g.items.map((it, iIdx) => ({
          id: it.id ?? `ai-upd-${idx}-${iIdx}`,
          group_id: g.id ?? `ag-upd-${idx}`,
          name: it.name,
          price: it.price,
          is_active: it.is_active,
          sort_order: it.sort_order,
        })),
      })),
    });
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    await deleteProduct(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
