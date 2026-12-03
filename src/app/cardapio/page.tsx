import {
  getActiveCampaign,
  getStoreSettings,
  listCategories,
  listDeliveryNeighborhoods,
  listProducts,
} from "@/lib/data/repository";
import { PublicCatalog } from "@/components/catalog/PublicCatalog";

export const dynamic = "force-dynamic";

export default async function CardapioPage() {
  const [store, categories, products, campaign, neighborhoods] =
    await Promise.all([
      getStoreSettings(),
      listCategories(true),
      listProducts({ scope: "public" }),
      getActiveCampaign(),
      listDeliveryNeighborhoods(),
    ]);

  return (
    <PublicCatalog
      store={store}
      categories={categories}
      products={products}
      campaign={campaign}
      neighborhoods={neighborhoods.filter((n) => n.active)}
    />
  );
}
