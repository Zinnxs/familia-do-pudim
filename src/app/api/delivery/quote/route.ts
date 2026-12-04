import { NextResponse } from "next/server";
import { z } from "zod";
import {
  listDeliveryNeighborhoods,
  listDeliveryTiers,
} from "@/lib/data/repository";
import { calculateFreightQuote, lookupCep } from "@/lib/delivery/freight";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";

const quoteSchema = z.object({
  cep: z.string().optional(),
  street: z.string().optional(),
  neighborhood: z.string().optional(),
  city: z.string().optional(),
  neighborhoodId: z.string().optional(),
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

    const [tiers, neighborhoods] = await Promise.all([
      listDeliveryTiers(),
      listDeliveryNeighborhoods(),
    ]);

    return NextResponse.json({
      tiers: tiers.filter((t) => t.active),
      neighborhoods: neighborhoods.filter((n) => n.active),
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

    const [tiers, neighborhoods] = await Promise.all([
      listDeliveryTiers(),
      listDeliveryNeighborhoods(),
    ]);

    const quote = await calculateFreightQuote(parsed, tiers, neighborhoods);
    return NextResponse.json({ quote });
  } catch (err) {
    return handleApiError(err);
  }
}
