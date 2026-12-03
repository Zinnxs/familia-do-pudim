import {
  countScheduledOrdersByDate,
  getActiveCampaign,
  getStoreSettings,
  listDeliveryNeighborhoods,
  listProducts,
} from "@/lib/data/repository";
import { ChristmasScheduler } from "@/components/catalog/ChristmasScheduler";

export const dynamic = "force-dynamic";

export default async function EncomendasPage() {
  const [store, campaign, products, neighborhoods] = await Promise.all([
    getStoreSettings(),
    getActiveCampaign(),
    listProducts({ scope: "public", onlySchedulable: true }),
    listDeliveryNeighborhoods(),
  ]);

  const dateUsage = campaign
    ? await countScheduledOrdersByDate(campaign.id)
    : {};

  return (
    <ChristmasScheduler
      store={store}
      campaign={campaign}
      products={products}
      neighborhoods={neighborhoods.filter((n) => n.active)}
      dateUsage={dateUsage}
    />
  );
}
