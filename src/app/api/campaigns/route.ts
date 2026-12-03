import { NextResponse } from "next/server";
import { z } from "zod";
import {
  countScheduledOrdersByDate,
  createCampaign,
  listCampaigns,
} from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const createCampaignSchema = z.object({
  name: z.string().min(2, "Informe o nome da campanha."),
  active: z.boolean().optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inicial inválida."),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data final inválida."),
  available_slots_json: z
    .array(z.string().min(1))
    .min(1, "Informe pelo menos 1 turno disponível."),
  max_orders_per_day: z.number().int().positive().nullable().optional(),
  deposit_percent: z.number().int().min(0).max(100).optional(),
  whatsapp_template: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") === "admin" ? "admin" : "public";
    if (scope === "admin") {
      await requireAdmin();
    }

    const campaigns = await listCampaigns(scope === "public");
    const usageByCampaign: Record<string, Record<string, number>> = {};

    for (const c of campaigns) {
      usageByCampaign[c.id] = await countScheduledOrdersByDate(c.id);
    }

    return NextResponse.json({ campaigns, usageByCampaign });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = createCampaignSchema.parse(body);
    if (parsed.end_date < parsed.start_date) {
      return NextResponse.json(
        { error: "A data final deve ser igual ou posterior à data inicial." },
        { status: 400 }
      );
    }
    const campaign = await createCampaign(parsed);
    return NextResponse.json({ campaign }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
