import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { getStoreSettings, listOperators } from "@/lib/data/repository";
import { SettingsManager } from "@/components/admin/settings/SettingsManager";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const op = await getCurrentOperator();
  if (!op || op.role !== "admin") redirect("/admin/cardapio");

  const [operators, store] = await Promise.all([
    listOperators(),
    getStoreSettings(),
  ]);

  return (
    <SettingsManager
      initialOperators={operators}
      initialStore={store}
      currentAdminId={op.id}
    />
  );
}
