import {
  countScheduledOrdersByDate,
  getActiveCampaign,
  getStoreSettings,
  listProducts,
} from "@/lib/data/repository";
import { ChristmasScheduler } from "@/components/catalog/ChristmasScheduler";

export const dynamic = "force-dynamic";

export default async function EncomendasPage() {
  const [store, campaign, products] = await Promise.all([
    getStoreSettings(),
    getActiveCampaign(),
    listProducts({ scope: "public", onlySchedulable: true }),
  ]);

  const dateUsage = campaign
    ? await countScheduledOrdersByDate(campaign.id)
    : {};

  return (
    <ChristmasScheduler
      store={store}
      campaign={campaign}
      products={products}
      dateUsage={dateUsage}
    />
  );
}
