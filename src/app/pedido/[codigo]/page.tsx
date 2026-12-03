import Link from "next/link";
import {
  getOrderByPublicCode,
  getStoreSettings,
  listCampaigns,
} from "@/lib/data/repository";
import { OrderTracker } from "@/components/catalog/OrderTracker";

export const dynamic = "force-dynamic";

export default async function PedidoTrackerPage({
  params,
}: {
  params: Promise<{ codigo: string }>;
}) {
  const { codigo } = await params;
  const [order, store, campaigns] = await Promise.all([
    getOrderByPublicCode(codigo),
    getStoreSettings(),
    listCampaigns(false),
  ]);

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-4 text-ink">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
          <h1 className="font-display text-3xl font-bold text-brand-deep">
            Pedido não encontrado
          </h1>
          <p className="mt-2 text-sm text-muted">
            Não localizamos o código <strong className="font-mono">{codigo}</strong>. Confira o link ou faça um novo pedido no cardápio.
          </p>
          <Link
            href="/cardapio"
            className="mt-6 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-deep"
          >
            Ir para o Cardápio
          </Link>
        </div>
      </div>
    );
  }

  const campaign = order.campaign_id
    ? campaigns.find((c) => c.id === order.campaign_id) ?? null
    : null;

  return (
    <OrderTracker
      initialOrder={order}
      campaign={campaign}
      store={{
        store_name: store.store_name,
        address: store.address,
        phone: store.phone,
        whatsapp: store.whatsapp,
        pix_key: store.pix_key,
        pix_receiver_name: store.pix_receiver_name,
      }}
    />
  );
}
