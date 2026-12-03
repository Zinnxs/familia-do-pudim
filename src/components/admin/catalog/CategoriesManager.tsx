"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { Category, Product } from "@/types/database";

interface CategoriesManagerProps {
  categories: Category[];
  products: Product[];
  onChanged: (categories: Category[]) => void;
  onRefreshAll: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

export function CategoriesManager({
  categories,
  products,
  onChanged,
  onRefreshAll,
  onNotify,
}: CategoriesManagerProps) {
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Safe Delete Modal State
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleteMode, setDeleteMode] = useState<"move" | "cascade">("move");
  const [targetCategoryId, setTargetCategoryId] = useState("");
  const [deleting, setDeleting] = useState(false);

  const countByCategory = new Map<string, number>();
  for (const p of products) {
    countByCategory.set(
      p.category_id,
      (countByCategory.get(p.category_id) ?? 0) + 1
    );
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDeleteTarget(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), active: true }),
      });
      const data = (await res.json()) as { category?: Category; error?: string };
      if (!res.ok || !data.category) {
        onNotify(data.error ?? "Erro ao criar categoria.", "error");
        return;
      }
      onChanged([...categories, data.category]);
      setNewName("");
      onNotify(`Categoria "${data.category.name}" criada.`);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(cat: Category) {
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !cat.active }),
      });
      const data = (await res.json()) as { category?: Category; error?: string };
      if (!res.ok || !data.category) {
        onNotify(data.error ?? "Erro ao atualizar categoria.", "error");
        return;
      }
      onChanged(
        categories.map((c) => (c.id === cat.id ? data.category! : c))
      );
      onNotify(
        `Categoria "${cat.name}" ${
          data.category.active ? "ativada" : "ocultada"
        }.`
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveRename(cat: Category) {
    if (!editingName.trim()) return;
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editingName.trim() }),
      });
      const data = (await res.json()) as { category?: Category; error?: string };
      if (!res.ok || !data.category) {
        onNotify(data.error ?? "Erro ao renomear categoria.", "error");
        return;
      }
      onChanged(
        categories.map((c) => (c.id === cat.id ? data.category! : c))
      );
      setEditingId(null);
      onNotify("Categoria renomeada.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const current = categories[index];
    const neighbor = categories[targetIndex];
    setBusyId(current.id);
    try {
      const [resA, resB] = await Promise.all([
        fetch(`/api/categories/${current.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order: neighbor.sort_order }),
        }),
        fetch(`/api/categories/${neighbor.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_order: current.sort_order }),
        }),
      ]);
      if (!resA.ok || !resB.ok) {
        onNotify("Não foi possível reordenar.", "error");
        return;
      }
      const next = [...categories];
      next[index] = { ...neighbor, sort_order: current.sort_order };
      next[targetIndex] = { ...current, sort_order: neighbor.sort_order };
      onChanged(next);
    } finally {
      setBusyId(null);
    }
  }

  function openDeleteModal(cat: Category) {
    const otherCats = categories.filter((c) => c.id !== cat.id);
    setDeleteTarget(cat);
    setDeleteMode(otherCats.length > 0 ? "move" : "cascade");
    setTargetCategoryId(otherCats[0]?.id ?? "");
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const count = countByCategory.get(deleteTarget.id) ?? 0;
    const payload =
      count === 0
        ? { mode: "block" as const }
        : deleteMode === "move"
        ? { mode: "move" as const, targetCategoryId }
        : { mode: "cascade" as const };

    setDeleting(true);
    try {
      const res = await fetch(`/api/categories/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error ?? "Erro ao excluir categoria.", "error");
        return;
      }
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      await onRefreshAll();
      onNotify(`Categoria "${deletedName}" removida.`);
    } finally {
      setDeleting(false);
    }
  }

  const deleteCount = deleteTarget
    ? countByCategory.get(deleteTarget.id) ?? 0
    : 0;
  const otherCategories = deleteTarget
    ? categories.filter((c) => c.id !== deleteTarget.id)
    : [];

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center"
      >
        <label htmlFor="new-category-name" className="sr-only">
          Nome da nova categoria
        </label>
        <input
          id="new-category-name"
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nova categoria (ex.: Pudins de Natal 2026)"
          className="flex-1 rounded-xl border border-border bg-bg/40 px-3.5 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
        />
        <button
          type="submit"
          disabled={creating || !newName.trim()}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Adicionar Categoria
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <ul className="divide-y divide-border">
          {categories.map((cat, idx) => {
            const count = countByCategory.get(cat.id) ?? 0;
            const isEditing = editingId === cat.id;
            const isBusy = busyId === cat.id;

            return (
              <li
                key={cat.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0 || isBusy}
                      onClick={() => handleMove(idx, -1)}
                      className="cursor-pointer rounded p-0.5 text-muted hover:text-ink disabled:opacity-30"
                      aria-label={`Mover ${cat.name} para cima`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === categories.length - 1 || isBusy}
                      onClick={() => handleMove(idx, 1)}
                      className="cursor-pointer rounded p-0.5 text-muted hover:text-ink disabled:opacity-30"
                      aria-label={`Mover ${cat.name} para baixo`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <label htmlFor={`rename-${cat.id}`} className="sr-only">
                        Novo nome da categoria
                      </label>
                      <input
                        id={`rename-${cat.id}`}
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="rounded-lg border border-primary bg-surface px-2.5 py-1 text-sm text-ink focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(cat)}
                        aria-label="Salvar novo nome"
                        className="cursor-pointer rounded-lg bg-success/15 p-1.5 text-success-ink"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancelar edição"
                        className="cursor-pointer rounded-lg p-1.5 text-muted"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {cat.name}
                      </p>
                      <p className="text-xs text-muted">
                        {count} {count === 1 ? "produto" : "produtos"}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleActive(cat)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                      cat.active
                        ? "border-success/30 bg-[#E8F5E9] text-success-ink"
                        : "border-warning/30 bg-[#FEF3C7] text-warning-ink"
                    }`}
                  >
                    {cat.active ? "Visível" : "Oculta"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(cat.id);
                      setEditingName(cat.name);
                    }}
                    className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-bg hover:text-primary"
                    title="Renomear categoria"
                    aria-label={`Renomear categoria ${cat.name}`}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openDeleteModal(cat)}
                    title={`Excluir categoria ${cat.name}`}
                    aria-label={`Excluir categoria ${cat.name}`}
                    className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-[#FEE2E2] hover:text-danger disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Safe Category Deletion Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cat-delete-modal-title"
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEE2E2] text-danger">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="cat-delete-modal-title"
                    className="font-display text-2xl font-bold text-ink"
                  >
                    Excluir Categoria
                  </h2>
                  <p className="text-xs font-semibold text-primary">
                    {deleteTarget.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Fechar janela de exclusão"
                className="cursor-pointer rounded-lg p-1 text-muted hover:bg-bg hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deleteCount === 0 ? (
              <p className="mt-4 text-sm text-muted">
                Esta categoria não possui produtos vinculados. Deseja excluí-la
                permanentemente?
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-muted">
                  Existem <strong className="text-ink">{deleteCount}</strong>{" "}
                  {deleteCount === 1
                    ? "produto vinculado"
                    : "produtos vinculados"}{" "}
                  a esta categoria. O que deseja fazer com{" "}
                  {deleteCount === 1 ? "ele" : "eles"}?
                </p>

                {otherCategories.length > 0 && (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-bg/60 p-3 text-xs">
                    <input
                      type="radio"
                      name="cat-delete-mode"
                      checked={deleteMode === "move"}
                      onChange={() => setDeleteMode("move")}
                      className="mt-0.5 accent-primary"
                    />
                    <div className="flex-1 space-y-2">
                      <p className="font-semibold text-ink">
                        Mover {deleteCount}{" "}
                        {deleteCount === 1 ? "produto" : "produtos"} para outra
                        categoria
                      </p>
                      {deleteMode === "move" && (
                        <div>
                          <label htmlFor="cat-move-target" className="sr-only">
                            Categoria de destino
                          </label>
                          <select
                            id="cat-move-target"
                            value={targetCategoryId}
                            onChange={(e) =>
                              setTargetCategoryId(e.target.value)
                            }
                            className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-primary"
                          >
                            {otherCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </label>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-danger/30 bg-[#FEE2E2]/40 p-3 text-xs">
                  <input
                    type="radio"
                    name="cat-delete-mode"
                    checked={deleteMode === "cascade"}
                    onChange={() => setDeleteMode("cascade")}
                    className="mt-0.5 accent-danger"
                  />
                  <div>
                    <p className="font-semibold text-danger">
                      Excluir categoria e apagar os {deleteCount}{" "}
                      {deleteCount === 1 ? "produto" : "produtos"} dela
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      O histórico de vendas passadas continua preservado.
                    </p>
                  </div>
                </label>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  (deleteCount > 0 &&
                    deleteMode === "move" &&
                    !targetCategoryId)
                }
                onClick={() => void handleConfirmDelete()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-danger px-4 py-2 text-xs font-bold text-white hover:bg-[#9F1D1D] disabled:opacity-50"
              >
                {deleting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
