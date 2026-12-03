import { NextResponse } from "next/server";
import { z } from "zod";
import { createProduct, listProducts } from "@/lib/data/repository";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const addonItemSchema = z.object({
  id: z.string().optional(),
  group_id: z.string().optional(),
  name: z.string().min(1, "Nome do complemento obrigatório."),
  price: z.number().min(0),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(1),
});

const addonGroupSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Nome do grupo obrigatório."),
  min_select: z.number().int().min(0).default(0),
  max_select: z.number().int().min(1).default(1),
  required: z.boolean().default(false),
  sort_order: z.number().int().default(1),
  items: z.array(addonItemSchema).default([]),
});

const createProductSchema = z.object({
  category_id: z.string().min(1, "Selecione uma categoria."),
  pdv_code: z.string().optional(),
  name: z.string().min(2, "Informe o nome do produto."),
  description: z.string().optional(),
  image_url: z.string().optional(),
  unit: z.enum(["UN", "KG", "L"]).optional(),
  cost_price: z.number().min(0).optional(),
  sale_price: z.number().min(0, "Preço de venda inválido."),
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") === "admin" ? "admin" : "public";
    const q = searchParams.get("q") ?? undefined;
    const categoryId = searchParams.get("categoryId") ?? undefined;
    const statusParam = searchParams.get("status");
    const status =
      statusParam === "active" || statusParam === "paused" ? statusParam : "all";
    const onlySchedulable = searchParams.get("onlySchedulable") === "true";

    if (scope === "admin") {
      const op = await requireStaff();
      const products = await listProducts({
        scope: "admin",
        q,
        categoryId,
        status,
        onlySchedulable,
      });
      if (op.role === "operator") {
        // Hide internal cost price from non-admin operators
        return NextResponse.json({
          products: products.map((p) => ({ ...p, cost_price: 0 })),
        });
      }
      return NextResponse.json({ products });
    }

    const products = await listProducts({
      scope: "public",
      q,
      categoryId,
      onlySchedulable,
    });
    return NextResponse.json({
      products: products.map((p) => ({
        id: p.id,
        category_id: p.category_id,
        pdv_code: p.pdv_code,
        name: p.name,
        description: p.description,
        image_url: p.image_url,
        unit: p.unit,
        sale_price: p.sale_price,
        is_active: p.is_active,
        show_online: p.show_online,
        allow_scheduling: p.allow_scheduling,
        sort_order: p.sort_order,
        addon_groups: p.addon_groups ?? [],
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = createProductSchema.parse(body);
    const product = await createProduct({
      ...parsed,
      addon_groups: parsed.addon_groups?.map((g, idx) => ({
        id: g.id ?? `ag-new-${idx}`,
        name: g.name,
        min_select: g.min_select,
        max_select: g.max_select,
        required: g.required,
        sort_order: g.sort_order,
        items: g.items.map((it, iIdx) => ({
          id: it.id ?? `ai-new-${idx}-${iIdx}`,
          group_id: g.id ?? `ag-new-${idx}`,
          name: it.name,
          price: it.price,
          is_active: it.is_active,
          sort_order: it.sort_order,
        })),
      })),
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
