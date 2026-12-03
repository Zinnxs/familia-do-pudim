import { requireStaff } from "@/lib/auth/session";
import { getStoreSettings, listAdminOrders } from "@/lib/data/repository";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { OrdersBoard } from "@/components/admin/orders/OrdersBoard";

export const dynamic = "force-dynamic";

export default async function AdminPedidosPage() {
  const operator = await requireStaff();
  const [initialOrders, store] = await Promise.all([
    listAdminOrders(operator, { limit: 150 }),
    getStoreSettings(),
  ]);

  return (
    <OrdersBoard
      initialOrders={initialOrders}
      store={store}
      supabaseEnabled={isSupabaseConfigured()}
    />
  );
}
