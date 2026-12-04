import { NextResponse } from "next/server";
import { z } from "zod";
import { createCatalogOrder } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { notifyStaffNewCatalogOrder } from "@/lib/push/web-push";

export const runtime = "nodejs";

const orderItemSchema = z.object({
  product_id: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  addon_item_ids: z.array(z.string()).optional(),
  notes: z.string().max(300).optional(),
});

const createOrderSchema = z.object({
  fulfillment_type: z.enum(["delivery", "pickup", "scheduled"]),
  scheduled_delivery_mode: z.enum(["pickup", "delivery"]).optional(),
  campaign_id: z.string().optional(),
  scheduled_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  scheduled_slot: z.string().optional(),
  customer_name: z.string().min(2, "Informe seu nome."),
  customer_phone: z.string().min(8, "Informe um WhatsApp válido."),
  customer_cpf: z.string().optional(),
  payment_method: z.enum(["dinheiro", "credito", "debito", "pix"]),
  change_for: z.number().min(0).nullable().optional(),
  notes: z.string().max(500).optional(),
  delivery: z
    .object({
      cep: z.string().optional(),
      street: z.string().min(2, "Informe o nome da rua."),
      number: z.string().min(1, "Informe o número."),
      complement: z.string().optional(),
      neighborhood: z.string().min(2, "Informe o bairro."),
      city: z.string().optional(),
      reference: z.string().optional(),
      lat: z.number().min(-90).max(90).optional(),
      lon: z.number().min(-180).max(180).optional(),
    })
    .optional(),
  items: z.array(orderItemSchema).min(1, "Sua sacola está vazia."),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `orders:create:${ip}`,
      limit: 12,
      windowMs: 10 * 60 * 1000,
      message:
        "Limite de criação de pedidos atingido temporariamente. Aguarde alguns minutos.",
    });
    const body = await request.json();
    const parsed = createOrderSchema.parse(body);
    const order = await createCatalogOrder(parsed);
    await notifyStaffNewCatalogOrder(order);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
