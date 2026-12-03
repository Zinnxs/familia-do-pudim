import { NextResponse } from "next/server";
import { getActiveCampaign, getStoreSettings } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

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
