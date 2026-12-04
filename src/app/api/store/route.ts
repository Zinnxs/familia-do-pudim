import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getActiveCampaign,
  getStoreSettings,
  updateStoreSettings,
} from "@/lib/data/repository";
import { requireAdmin, requireStaff } from "@/lib/auth/session";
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");
    const [store, campaign] = await Promise.all([
      getStoreSettings(),
      getActiveCampaign(),
    ]);

    if (scope === "admin") {
      await requireStaff();
      return NextResponse.json({ store, campaign });
    }

    return NextResponse.json({
      store: {
        id: store.id,
        store_name: store.store_name,
        legal_name: store.legal_name,
        cnpj: store.cnpj,
        address: store.address,
        phone: store.phone,
        whatsapp: store.whatsapp,
        instagram_handle: store.instagram_handle,
        instagram_url: store.instagram_url,
        opening_hours_json: store.opening_hours_json,
        min_order_value: store.min_order_value,
        pix_key: store.pix_key,
        pix_receiver_name: store.pix_receiver_name,
        is_open_override: store.is_open_override,
        freight_pricing_mode: store.freight_pricing_mode,
        freight_max_km: store.freight_max_km,
      },
      campaign,
    });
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
