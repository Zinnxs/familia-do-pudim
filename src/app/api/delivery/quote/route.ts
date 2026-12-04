import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getStoreSettings,
  listDeliveryTiers,
} from "@/lib/data/repository";
import { calculateFreightQuote, lookupCep } from "@/lib/delivery/freight";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";

const quoteSchema = z.object({
  cep: z.string().max(12).optional(),
  street: z.string().max(160).optional(),
  neighborhood: z.string().max(120).optional(),
  city: z.string().max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
});

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `delivery:quote:${ip}`,
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    const { searchParams } = new URL(request.url);
    const cep = searchParams.get("cep");

    if (cep) {
      const address = await lookupCep(cep);
      return NextResponse.json({ address });
    }

    const [store, tiers] = await Promise.all([
      getStoreSettings(),
      listDeliveryTiers(),
    ]);

    return NextResponse.json({
      mode: store.freight_pricing_mode,
      max_km: store.freight_max_km,
      tiers: tiers.filter((t) => t.active),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `delivery:quote:${ip}`,
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    const body = await request.json();
    const parsed = quoteSchema.parse(body);

    const [store, tiers] = await Promise.all([
      getStoreSettings(),
      listDeliveryTiers(),
    ]);

    const quote = await calculateFreightQuote(parsed, tiers, store);
    return NextResponse.json({ quote });
  } catch (err) {
    return handleApiError(err);
  }
}
