import { NextResponse } from "next/server";
import {
  getOrderByPublicCode,
  getStoreSettings,
  listCampaigns,
} from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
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

    return NextResponse.json({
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
    });
  } catch (err) {
    return handleApiError(err);
  }
}
