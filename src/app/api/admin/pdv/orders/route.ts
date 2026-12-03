import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createPdvOrder } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const pdvOrderItemSchema = z.object({
  product_id: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  addon_item_ids: z.array(z.string()).optional(),
  notes: z.string().max(300).optional(),
});

const createPdvOrderSchema = z.object({
  origin: z.enum(["pdv", "whatsapp", "ifood", "99food"]).default("pdv"),
  fulfillment_type: z
    .enum(["counter", "pickup", "dine_in", "delivery"])
    .default("counter"),
  customer_name: z.string().max(120).optional(),
  customer_phone: z.string().max(40).optional(),
  customer_cpf: z.string().max(20).optional(),
  payment_method: z.enum(["dinheiro", "credito", "debito", "pix"]),
  change_for: z.number().min(0).nullable().optional(),
  discount: z.number().min(0).optional(),
  delivery_fee: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
  items: z.array(pdvOrderItemSchema).min(1, "Adicione pelo menos um item."),
});

export async function POST(request: Request) {
  try {
    const operator = await requireStaff();
    const body = await request.json();
    const parsed = createPdvOrderSchema.parse(body);
    const order = await createPdvOrder(operator, parsed);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
