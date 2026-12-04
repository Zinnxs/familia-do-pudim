import { NextResponse } from "next/server";
import {
  getOrderByPublicCode,
  getStoreSettings,
  listCampaigns,
} from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `orders:public-get:${ip}`,
      limit: 120,
      windowMs: 5 * 60 * 1000,
    });
    const { code } = await context.params;
    const [order, store, campaigns] = await Promise.all([
      getOrderByPublicCode(code),
      getStoreSettings(),
      listCampaigns(false),
    ]);

    if (!order) {
      return NextResponse.json(
        { error: "Pedido não encontrado." },
        { status: 404 }
      );
    }

    const campaign = order.campaign_id
      ? campaigns.find((c) => c.id === order.campaign_id) ?? null
      : null;

    return NextResponse.json(
      {
        order,
        campaign,
        store: {
          store_name: store.store_name,
          address: store.address,
          phone: store.phone,
          whatsapp: store.whatsapp,
          pix_key: store.pix_key,
          pix_receiver_name: store.pix_receiver_name,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
