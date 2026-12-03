import { requireStaff } from "@/lib/auth/session";
import {
  getOpenCashRegister,
  getStoreSettings,
  listCategories,
  listProducts,
} from "@/lib/data/repository";
import { PdvClient } from "@/components/admin/pdv/PdvClient";

export const dynamic = "force-dynamic";

export default async function AdminPdvPage() {
  await requireStaff();
  const [categories, products, store, openRegister] = await Promise.all([
    listCategories(true),
    listProducts({ scope: "admin", status: "active" }),
    getStoreSettings(),
    getOpenCashRegister(),
  ]);

  return (
    <PdvClient
      categories={categories}
      products={products}
      store={store}
      initialOpenRegister={openRegister}
    />
  );
}
