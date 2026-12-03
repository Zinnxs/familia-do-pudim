import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getActiveCampaign,
  getStoreSettings,
  updateStoreSettings,
} from "@/lib/data/repository";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const updateStoreSchema = z.object({
  store_name: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(30).optional(),
  whatsapp: z.string().min(10).max(20).optional(),
  pix_key: z.string().min(3).max(140).optional(),
  pix_receiver_name: z.string().min(2).max(120).optional(),
  min_order_value: z.number().min(0).max(10000).optional(),
  is_open_override: z.boolean().nullable().optional(),
});

export async function GET() {
  try {
    const [store, campaign] = await Promise.all([
      getStoreSettings(),
      getActiveCampaign(),
    ]);
    return NextResponse.json({ store, campaign });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = updateStoreSchema.parse(body);
    const store = await updateStoreSettings(parsed);
    return NextResponse.json({ store });
  } catch (err) {
    return handleApiError(err);
  }
}
