import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import {
  countScheduledOrdersByDate,
  listCampaigns,
} from "@/lib/data/repository";
import { CampaignsManager } from "@/components/admin/campaigns/CampaignsManager";

export const dynamic = "force-dynamic";

export default async function CampanhasPage() {
  const op = await getCurrentOperator();
  if (op?.role !== "admin") redirect("/admin/cardapio");

  const campaigns = await listCampaigns(false);
  const usageByCampaign: Record<string, Record<string, number>> = {};

  for (const c of campaigns) {
    usageByCampaign[c.id] = await countScheduledOrdersByDate(c.id);
  }

  return (
    <CampaignsManager
      initialCampaigns={campaigns}
      usageByCampaign={usageByCampaign}
    />
  );
}
