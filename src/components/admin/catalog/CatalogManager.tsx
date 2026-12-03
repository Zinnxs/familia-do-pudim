"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  FileSpreadsheet,
  FolderTree,
  PackageCheck,
  XCircle,
} from "lucide-react";
import { ProductsTable } from "./ProductsTable";
import { ProductFormModal } from "./ProductFormModal";
import { CategoriesManager } from "./CategoriesManager";
import { ConsumerImporter } from "./ConsumerImporter";
import type { Category, Product, UserRole } from "@/types/database";

interface CatalogManagerProps {
  initialProducts: Product[];
  initialCategories: Category[];
  role: UserRole;
}

type CatalogTab = "produtos" | "categorias" | "importar";

export function CatalogManager({
  initialProducts,
  initialCategories,
  role,
}: CatalogManagerProps) {
  const router = useRouter();
  const isAdmin = role === "admin";

  const [tab, setTab] = useState<CatalogTab>("produtos");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">(
    "all"
  );
  const [onlyScheduling, setOnlyScheduling] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [modalProduct, setModalProduct] = useState<Product | null | undefined>(
    undefined
  );
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  function notify(message: string, tone: "success" | "error" = "success") {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3800);
  }

  async function refreshFromServer() {
    const [prodRes, catRes] = await Promise.all([
      fetch("/api/products?scope=admin"),
      fetch("/api/categories"),
    ]);
    if (prodRes.ok) {
      const pData = (await prodRes.json()) as { products: Product[] };
      setProducts(pData.products);
    }
    if (catRes.ok) {
      const cData = (await catRes.json()) as { categories: Category[] };
      setCategories(cData.categories);
    }
    router.refresh();
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category_id !== categoryFilter) {
        return false;
      }
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "paused" && p.is_active) return false;
      if (onlyScheduling && !p.allow_scheduling) return false;
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchPdv = p.pdv_code.toLowerCase().includes(q);
        if (!matchName && !matchPdv) return false;
      }
      return true;
    });
  }, [products, searchQuery, categoryFilter, statusFilter, onlyScheduling]);

  const stats = useMemo(() => {
    const activeCount = products.filter((p) => p.is_active).length;
    const pausedCount = products.length - activeCount;
    const natalCount = products.filter((p) => p.allow_scheduling).length;
    return {
      total: products.length,
      activeCount,
      pausedCount,
      natalCount,
    };
  }, [products]);

  async function handleToggleActive(product: Product) {
    const nextValue = !product.is_active;
    setTogglingId(product.id);
    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, is_active: nextValue } : p
      )
    );

    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextValue }),
      });
      const data = (await res.json()) as { product?: Product; error?: string };
      if (!res.ok || !data.product) {
        throw new Error(data.error ?? "Erro ao alterar status.");
      }
      notify(
        `${product.name} agora está ${nextValue ? "Ativo" : "Pausado"} no catálogo.`
      );
    } catch (err) {
      // Rollback optimistic update
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, is_active: !nextValue } : p
        )
      );
      notify(
        err instanceof Error ? err.message : "Falha ao atualizar status.",
        "error"
      );
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDuplicate(product: Product) {
    const res = await fetch(`/api/products/${product.id}/duplicate`, {
      method: "POST",
    });
    const data = (await res.json()) as { product?: Product; error?: string };
    if (!res.ok || !data.product) {
      notify(data.error ?? "Erro ao duplicar produto.", "error");
      return;
    }
    setProducts((prev) => [...prev, data.product!]);
    notify(`Cópia criada como pausada: ${data.product.name}`);
  }

  async function handleDelete(product: Product) {
    if (!window.confirm(`Excluir "${product.name}" permanentemente?`)) {
      return;
    }
    const res = await fetch(`/api/products/${product.id}`, {
      method: "DELETE",
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(data.error ?? "Erro ao excluir produto.", "error");
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== product.id));
    notify(`Produto "${product.name}" removido.`);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Stats */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-brand-deep">
            Gestão do Cardápio
          </h1>
          <p className="mt-1 text-sm text-muted">
            {isAdmin
              ? "Controle produtos, Código PDV, preços, encomendas de Natal e status em tempo real."
              : "Pause ou ative itens em 1 clique para controlar o que aparece no Catálogo Online."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-xl border border-border bg-surface px-3 py-1.5 font-medium text-ink">
            Total: <strong className="font-mono">{stats.total}</strong>
          </span>
          <span className="rounded-xl border border-success/30 bg-success/10 px-3 py-1.5 font-medium text-success">
            Ativos: <strong className="font-mono">{stats.activeCount}</strong>
          </span>
          <span className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-1.5 font-medium text-warning">
            Pausados: <strong className="font-mono">{stats.pausedCount}</strong>
          </span>
          <span className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-1.5 font-medium text-[#7A5D12]">
            Natal: <strong className="font-mono">{stats.natalCount}</strong>
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setTab("produtos")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
            tab === "produtos"
              ? "bg-primary text-white"
              : "border border-border bg-surface text-ink hover:border-primary"
          }`}
        >
          <PackageCheck className="h-4 w-4" />
          Produtos ({products.length})
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setTab("categorias")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                tab === "categorias"
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-ink hover:border-primary"
              }`}
            >
              <FolderTree className="h-4 w-4" />
              Categorias ({categories.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("importar")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                tab === "importar"
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-ink hover:border-primary"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Importar do Consumer
            </button>
          </>
        )}
      </div>

      {/* Active Tab Body */}
      {tab === "produtos" && (
        <ProductsTable
          products={filteredProducts}
          categories={categories}
          role={role}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onlyScheduling={onlyScheduling}
          onOnlySchedulingChange={setOnlyScheduling}
          togglingId={togglingId}
          onToggleActive={handleToggleActive}
          onCreateNew={() => setModalProduct(null)}
          onEdit={(p) => setModalProduct(p)}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
        />
      )}

      {tab === "categorias" && isAdmin && (
        <CategoriesManager
          categories={categories}
          products={products}
          onChanged={(next) => {
            setCategories(next);
            router.refresh();
          }}
          onRefreshAll={refreshFromServer}
          onNotify={notify}
        />
      )}

      {tab === "importar" && isAdmin && (
        <ConsumerImporter
          onImported={() => void refreshFromServer()}
          onNotify={notify}
        />
      )}

      {/* Product Create/Edit Modal */}
      {modalProduct !== undefined && isAdmin && (
        <ProductFormModal
          product={modalProduct}
          categories={categories}
          onClose={() => setModalProduct(undefined)}
          onSaved={(saved, isNew) => {
            if (isNew) {
              setProducts((prev) => [...prev, saved]);
              notify(`Produto "${saved.name}" criado.`);
            } else {
              setProducts((prev) =>
                prev.map((p) => (p.id === saved.id ? saved : p))
              );
              notify(`Produto "${saved.name}" atualizado.`);
            }
            setModalProduct(undefined);
            router.refresh();
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${
            toast.tone === "error"
              ? "border-danger/30 bg-surface text-danger"
              : "border-success/30 bg-surface text-success"
          }`}
        >
          {toast.tone === "error" ? (
            <XCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span className="text-ink">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
