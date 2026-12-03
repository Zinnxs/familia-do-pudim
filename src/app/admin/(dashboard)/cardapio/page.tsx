import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { listCategories, listProducts } from "@/lib/data/repository";
import { CatalogManager } from "@/components/admin/catalog/CatalogManager";

export const dynamic = "force-dynamic";

export default async function AdminCardapioPage() {
  const operator = await getCurrentOperator();
  if (!operator) {
    redirect("/admin/login");
  }

  const [categories, rawProducts] = await Promise.all([
    listCategories(false),
    listProducts({ scope: "admin" }),
  ]);

  const products =
    operator.role === "operator"
      ? rawProducts.map((p) => ({ ...p, cost_price: 0 }))
      : rawProducts;

  return (
    <CatalogManager
      initialProducts={products}
      initialCategories={categories}
      role={operator.role}
    />
  );
}
