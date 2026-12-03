import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createPdvOrder } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";
import type { Order } from "@/types/database";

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

interface IdempotencyRecord {
  state: "in_progress" | "succeeded";
  requestHash: string;
  order?: Order;
  expiresAt: number;
}

const IDEMPOTENCY_TTL_MS = 15 * 60 * 1000;
const idempotencyStore = new Map<string, IdempotencyRecord>();

function pruneExpiredKeys(now: number) {
  for (const [key, entry] of idempotencyStore.entries()) {
    if (entry.expiresAt <= now) {
      idempotencyStore.delete(key);
    }
  }
}

export async function POST(request: Request) {
  let scopedKey: string | null = null;

  try {
    const operator = await requireStaff();
    const rawBody = await request.text();
    const parsed = createPdvOrderSchema.parse(JSON.parse(rawBody));

    const idempotencyKey = request.headers.get("idempotency-key")?.trim();
    if (idempotencyKey && idempotencyKey.length <= 120) {
      const now = Date.now();
      pruneExpiredKeys(now);
      scopedKey = `${operator.id}:${idempotencyKey}`;
      const requestHash = createHash("sha256").update(rawBody).digest("hex");
      const existing = idempotencyStore.get(scopedKey);

      if (existing) {
        if (existing.requestHash !== requestHash) {
          return NextResponse.json(
            {
              error:
                "Chave de idempotência reutilizada com dados diferentes.",
            },
            { status: 422 }
          );
        }
        if (existing.state === "in_progress") {
          return NextResponse.json(
            { error: "Esta venda já está sendo processada. Aguarde." },
            { status: 409 }
          );
        }
        if (existing.order) {
          return NextResponse.json({ order: existing.order }, { status: 200 });
        }
      }

      idempotencyStore.set(scopedKey, {
        state: "in_progress",
        requestHash,
        expiresAt: now + IDEMPOTENCY_TTL_MS,
      });
    }

    const order = await createPdvOrder(operator, parsed);

    if (scopedKey) {
      const rec = idempotencyStore.get(scopedKey);
      if (rec) {
        idempotencyStore.set(scopedKey, {
          ...rec,
          state: "succeeded",
          order,
          expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
        });
      }
    }

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (scopedKey) {
      const rec = idempotencyStore.get(scopedKey);
      if (rec?.state === "in_progress") {
        idempotencyStore.delete(scopedKey);
      }
    }
    return handleApiError(err);
  }
}
