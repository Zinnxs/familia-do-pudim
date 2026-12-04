import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import {
  getStoreSettings,
  listDeliveryTiers,
  listOperators,
} from "@/lib/data/repository";
import { SettingsManager } from "@/components/admin/settings/SettingsManager";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const op = await getCurrentOperator();
  if (!op || op.role !== "admin") redirect("/admin/cardapio");

  const [operators, store, tiers] = await Promise.all([
    listOperators(),
    getStoreSettings(),
    listDeliveryTiers(),
  ]);

  return (
    <SettingsManager
      initialOperators={operators}
      initialStore={store}
      initialTiers={tiers}
      currentAdminId={op.id}
    />
  );
}
