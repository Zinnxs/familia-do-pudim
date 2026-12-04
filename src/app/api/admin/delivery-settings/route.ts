import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getStoreSettings,
  listDeliveryTiers,
  saveDeliverySettings,
} from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const tierSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().min(2, "Informe a descrição da faixa.").max(80),
    min_km: z.number().min(0, "KM inicial deve ser >= 0.").max(100),
    max_km: z.number().min(0.1, "KM final deve ser > 0.").max(100),
    fee: z.number().min(0, "Valor do frete inválido.").max(250),
    estimated_minutes: z.number().int().min(5).max(240).default(35),
    active: z.boolean().default(true),
  })
  .refine((t) => t.max_km >= t.min_km, {
    message: "KM final deve ser maior ou igual ao KM inicial.",
  });

const saveDeliverySchema = z
  .object({
    freight_pricing_mode: z.enum(["per_km", "tiers"]),
    freight_price_per_km: z.number().min(0).max(100),
    freight_min_fee: z.number().min(0).max(250),
    freight_max_km: z.number().min(0.5).max(100),
    freight_estimated_base_minutes: z.number().int().min(5).max(240),
    tiers: z.array(tierSchema).max(30),
  })
  .refine(
    (data) =>
      data.freight_pricing_mode !== "tiers" ||
      data.tiers.some((t) => t.active),
    {
      message: "Ative pelo menos uma faixa de KM antes de salvar no modo Faixas.",
    }
  );

export async function GET() {
  try {
    await requireAdmin();
    const [store, tiers] = await Promise.all([
      getStoreSettings(),
      listDeliveryTiers(),
    ]);
    return NextResponse.json({ store, tiers });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = saveDeliverySchema.parse(body);
    const result = await saveDeliverySettings(parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
