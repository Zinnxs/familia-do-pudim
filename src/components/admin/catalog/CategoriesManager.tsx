"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Edit3, Plus, Trash2, X } from "lucide-react";
import type { Category, Product } from "@/types/database";

interface CategoriesManagerProps {
  categories: Category[];
  products: Product[];
  onChanged: (categories: Category[]) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

export function CategoriesManager({
  categories,
  products,
  onChanged,
  onNotify,
}: CategoriesManagerProps) {
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const countByCategory = new Map<string, number>();
  for (const p of products) {
    countByCategory.set(
      p.category_id,
      (countByCategory.get(p.category_id) ?? 0) + 1
    );
  }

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

  async function handleDelete(cat: Category) {
    setBusyId(cat.id);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error ?? "Erro ao excluir categoria.", "error");
        return;
      }
      onChanged(categories.filter((c) => c.id !== cat.id));
      onNotify(`Categoria "${cat.name}" excluída.`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center"
      >
        <input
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
          <Plus className="h-4 w-4" />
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
                      aria-label="Mover para cima"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === categories.length - 1 || isBusy}
                      onClick={() => handleMove(idx, 1)}
                      className="cursor-pointer rounded p-0.5 text-muted hover:text-ink disabled:opacity-30"
                      aria-label="Mover para baixo"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="rounded-lg border border-primary bg-surface px-2.5 py-1 text-sm text-ink focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(cat)}
                        className="cursor-pointer rounded-lg bg-success/15 p-1.5 text-success"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="cursor-pointer rounded-lg p-1.5 text-muted"
                      >
                        <X className="h-4 w-4" />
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
                        ? "border-success/30 bg-success/10 text-success"
                        : "border-warning/30 bg-warning/10 text-warning"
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
                    title="Renomear"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || count > 0}
                    onClick={() => handleDelete(cat)}
                    title={
                      count > 0
                        ? "Remova ou mova os produtos antes de excluir"
                        : "Excluir categoria"
                    }
                    className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
