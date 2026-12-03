"use client";

import Image from "next/image";
import {
  CalendarHeart,
  Copy,
  Edit3,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { calcMarginPercent, formatBRL } from "@/lib/utils";
import type { Category, Product, UserRole } from "@/types/database";

interface ProductsTableProps {
  products: Product[];
  categories: Category[];
  role: UserRole;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (id: string) => void;
  statusFilter: "all" | "active" | "paused";
  onStatusFilterChange: (s: "all" | "active" | "paused") => void;
  onlyScheduling: boolean;
  onOnlySchedulingChange: (v: boolean) => void;
  togglingId: string | null;
  onToggleActive: (product: Product) => void;
  onCreateNew: () => void;
  onEdit: (product: Product) => void;
  onDuplicate: (product: Product) => void;
  onDelete: (product: Product) => void;
}

export function ProductsTable({
  products,
  categories,
  role,
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  statusFilter,
  onStatusFilterChange,
  onlyScheduling,
  onOnlySchedulingChange,
  togglingId,
  onToggleActive,
  onCreateNew,
  onEdit,
  onDuplicate,
  onDelete,
}: ProductsTableProps) {
  const isAdmin = role === "admin";
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar por nome ou Código PDV..."
              className="w-full rounded-xl border border-border bg-bg/40 py-2 pr-3 pl-9 text-sm text-ink placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            aria-label="Filtrar por categoria"
            className="rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
          >
            <option value="all">Todas as categorias</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              onStatusFilterChange(e.target.value as "all" | "active" | "paused")
            }
            aria-label="Filtrar por status"
            className="rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
          >
            <option value="all">Todos os status</option>
            <option value="active">Somente Ativos</option>
            <option value="paused">Somente Pausados</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={onlyScheduling}
              onChange={(e) => onOnlySchedulingChange(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            Encomenda Natal
          </label>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" />
            Novo Produto
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-bg/60 text-xs font-semibold text-muted">
                <th className="px-4 py-3">Cód. PDV</th>
                <th className="px-4 py-3">Produto</th>
                {isAdmin && <th className="px-4 py-3 text-right">Custo</th>}
                <th className="px-4 py-3 text-right">Venda</th>
                {isAdmin && <th className="px-4 py-3 text-right">Margem</th>}
                <th className="px-4 py-3">Catálogo Online</th>
                {isAdmin && <th className="px-4 py-3 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {products.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 4}
                    className="px-4 py-10 text-center text-sm text-muted"
                  >
                    Nenhum produto encontrado para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const margin = calcMarginPercent(
                    product.cost_price,
                    product.sale_price
                  );
                  const isToggling = togglingId === product.id;

                  return (
                    <tr
                      key={product.id}
                      className="transition-colors hover:bg-bg/40"
                    >
                      <td className="px-4 py-3 align-middle">
                        <span className="inline-block rounded-lg border border-border bg-bg px-2 py-1 font-mono text-xs font-semibold text-brand-deep">
                          {product.pdv_code || "—"}
                        </span>
                      </td>

                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border bg-bg">
                            {product.image_url ? (
                              <Image
                                src={product.image_url}
                                alt={product.name}
                                fill
                                className="object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center p-1.5">
                                <Image
                                  src="/brand/logo-selo-circular-transparente.png"
                                  alt=""
                                  width={28}
                                  height={28}
                                  className="h-6 w-6 object-contain opacity-60"
                                />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-ink">
                              {product.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                              <span>
                                {categoryMap.get(product.category_id) ?? "Geral"}
                              </span>
                              {product.allow_scheduling && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-[#7A5D12]">
                                  <CalendarHeart className="h-3 w-3" />
                                  Natal
                                </span>
                              )}
                              {!product.show_online && (
                                <span className="rounded-full bg-border/60 px-2 py-0.5 text-[11px] text-muted">
                                  Só PDV
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {isAdmin && (
                        <td className="px-4 py-3 text-right align-middle font-mono text-xs text-muted">
                          {formatBRL(product.cost_price)}
                        </td>
                      )}

                      <td className="px-4 py-3 text-right align-middle font-mono font-semibold text-brand-deep">
                        {formatBRL(product.sale_price)}
                      </td>

                      {isAdmin && (
                        <td className="px-4 py-3 text-right align-middle font-mono text-xs text-ink">
                          {margin.toFixed(0)}%
                        </td>
                      )}

                      <td className="px-4 py-3 align-middle">
                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={() => onToggleActive(product)}
                          role="switch"
                          aria-checked={product.is_active}
                          aria-label={`Alternar status de ${product.name}`}
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            product.is_active
                              ? "border-success/30 bg-success/10 text-success hover:bg-success/20"
                              : "border-warning/30 bg-warning/10 text-warning hover:bg-warning/20"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              product.is_active ? "bg-success" : "bg-warning"
                            }`}
                          />
                          {product.is_active ? "Ativo" : "Pausado"}
                        </button>
                      </td>

                      {isAdmin && (
                        <td className="px-4 py-3 text-right align-middle">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEdit(product)}
                              title="Editar"
                              className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-bg hover:text-primary"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicate(product)}
                              title="Duplicar"
                              className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-bg hover:text-primary"
                            >
                              <Copy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(product)}
                              title="Excluir"
                              className="cursor-pointer rounded-lg p-1.5 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
