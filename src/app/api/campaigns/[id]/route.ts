import { NextResponse } from "next/server";
import { z } from "zod";
import { updateCampaign } from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const updateCampaignSchema = z.object({
  name: z.string().min(2).optional(),
  active: z.boolean().optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  available_slots_json: z.array(z.string().min(1)).min(1).optional(),
  max_orders_per_day: z.number().int().positive().nullable().optional(),
  deposit_percent: z.number().int().min(0).max(100).optional(),
  whatsapp_template: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateCampaignSchema.parse(body);
    const campaign = await updateCampaign(id, parsed);
    return NextResponse.json({ campaign });
  } catch (err) {
    return handleApiError(err);
  }
}
