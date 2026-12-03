"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { calcMarginPercent } from "@/lib/utils";
import type {
  AddonGroup,
  Category,
  Product,
  ProductUnit,
} from "@/types/database";

interface ProductFormModalProps {
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: (saved: Product, isNew: boolean) => void;
}

type ModalTab = "principal" | "complementos" | "fiscal";

export function ProductFormModal({
  product,
  categories,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const isNew = !product;
  const [tab, setTab] = useState<ModalTab>("principal");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState(
    product?.category_id ?? categories[0]?.id ?? ""
  );
  const [pdvCode, setPdvCode] = useState(product?.pdv_code ?? "");
  const [unit, setUnit] = useState<ProductUnit>(product?.unit ?? "UN");
  const [costPrice, setCostPrice] = useState(
    String(product?.cost_price ?? 0)
  );
  const [salePrice, setSalePrice] = useState(
    String(product?.sale_price ?? 0)
  );
  const [description, setDescription] = useState(product?.description ?? "");
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? "");
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [showInPdv, setShowInPdv] = useState(product?.show_in_pdv ?? true);
  const [showOnline, setShowOnline] = useState(product?.show_online ?? true);
  const [allowScheduling, setAllowScheduling] = useState(
    product?.allow_scheduling ?? false
  );

  const [ncm, setNcm] = useState(product?.ncm ?? "19059090");
  const [cfop, setCfop] = useState(product?.cfop ?? "5102");
  const [csosn, setCsosn] = useState(product?.csosn ?? "102");
  const [cest, setCest] = useState(product?.cest ?? "");

  const [addonGroups, setAddonGroups] = useState<
    Omit<AddonGroup, "product_id">[]
  >(
    product?.addon_groups?.map((g) => ({
      id: g.id,
      name: g.name,
      min_select: g.min_select,
      max_select: g.max_select,
      required: g.required,
      sort_order: g.sort_order,
      items: g.items.map((it) => ({ ...it })),
    })) ?? []
  );

  const numericCost = Number(costPrice) || 0;
  const numericSale = Number(salePrice) || 0;
  const margin = calcMarginPercent(numericCost, numericSale);

  function addAddonGroup() {
    const tempId = `ag-${Date.now()}`;
    setAddonGroups((prev) => [
      ...prev,
      {
        id: tempId,
        name: "Adicionais opcionais",
        min_select: 0,
        max_select: 1,
        required: false,
        sort_order: prev.length + 1,
        items: [
          {
            id: `ai-${Date.now()}`,
            group_id: tempId,
            name: "Calda extra de caramelo",
            price: 2.5,
            is_active: true,
            sort_order: 1,
          },
        ],
      },
    ]);
  }

  function removeAddonGroup(idx: number) {
    setAddonGroups((prev) => prev.filter((_, i) => i !== idx));
  }

  function addAddonItem(groupIdx: number) {
    setAddonGroups((prev) =>
      prev.map((g, idx) =>
        idx === groupIdx
          ? {
              ...g,
              items: [
                ...g.items,
                {
                  id: `ai-${Date.now()}-${g.items.length}`,
                  group_id: g.id,
                  name: "",
                  price: 0,
                  is_active: true,
                  sort_order: g.items.length + 1,
                },
              ],
            }
          : g
      )
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const payload = {
      category_id: categoryId,
      pdv_code: pdvCode,
      name,
      description,
      image_url: imageUrl,
      unit,
      cost_price: Number(costPrice) || 0,
      sale_price: Number(salePrice) || 0,
      is_active: isActive,
      show_in_pdv: showInPdv,
      show_online: showOnline,
      allow_scheduling: allowScheduling,
      ncm,
      cfop,
      csosn,
      cest,
      addon_groups: addonGroups
        .filter((g) => g.name.trim() !== "")
        .map((g, gIdx) => ({
          ...g,
          sort_order: gIdx + 1,
          items: g.items.filter((it) => it.name.trim() !== ""),
        })),
    };

    try {
      const res = await fetch(
        isNew ? "/api/products" : `/api/products/${product.id}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as { product?: Product; error?: string };
      if (!res.ok || !data.product) {
        setError(data.error ?? "Erro ao salvar produto.");
        return;
      }
      onSaved(data.product, isNew);
    } catch {
      setError("Falha de conexão ao salvar produto.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-brand-deep">
              {isNew ? "Novo Produto" : `Editar · ${product.name}`}
            </h2>
            <p className="text-xs text-muted">
              Configure valores, visibilidade, encomendas de Natal e dados fiscais.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-border p-1.5 text-muted hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex gap-1 border-b border-border bg-bg/50 px-6 pt-2">
          {(
            [
              { id: "principal", label: "Principal" },
              { id: "complementos", label: "Complementos" },
              { id: "fiscal", label: "Fiscal (NFC-e)" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`cursor-pointer border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? "border-primary text-brand-deep"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6">
          {tab === "principal" && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Nome do produto *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Pudim Individual Tradicional"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Código PDV
                  </label>
                  <input
                    type="text"
                    value={pdvCode}
                    onChange={(e) => setPdvCode(e.target.value)}
                    placeholder="Ex.: 157"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Categoria *
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Vender este item como
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as ProductUnit)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  >
                    <option value="UN">Unidade (UN)</option>
                    <option value="KG">Quilo (KG)</option>
                    <option value="L">Litro (L)</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Preço de Custo (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Preço de Venda (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm font-semibold text-brand-deep focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
                <div className="rounded-xl border border-border bg-bg/60 px-3 py-2">
                  <p className="text-[11px] font-medium text-muted">
                    Margem estimada
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold text-primary">
                    {margin.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Descrição para o Catálogo Online
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ingredientes, peso aproximado e diferenciais artesanais..."
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  URL da foto do produto (opcional)
                </label>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... (se vazio, usa o selo artesanal da marca)"
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="grid gap-2.5 rounded-xl border border-border bg-bg/50 p-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-success"
                  />
                  Produto Ativo (disponível para venda)
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={allowScheduling}
                    onChange={(e) => setAllowScheduling(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  Aceita Agendamento (Encomenda de Natal)
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={showOnline}
                    onChange={(e) => setShowOnline(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Exibir no Catálogo Online
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={showInPdv}
                    onChange={(e) => setShowInPdv(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Exibir no PDV / Caixa
                </label>
              </div>
            </div>
          )}

          {tab === "complementos" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted">
                  Opcional: adicione opções extras (ex.: calda adicional, embalagem presente).
                </p>
                <button
                  type="button"
                  onClick={addAddonGroup}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-semibold text-primary hover:border-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar grupo
                </button>
              </div>

              {addonGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted">
                  Nenhum grupo de complementos configurado para este produto.
                </div>
              ) : (
                addonGroups.map((group, gIdx) => (
                  <div
                    key={group.id}
                    className="space-y-3 rounded-xl border border-border bg-bg/40 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={group.name}
                        onChange={(e) =>
                          setAddonGroups((prev) =>
                            prev.map((g, idx) =>
                              idx === gIdx ? { ...g, name: e.target.value } : g
                            )
                          )
                        }
                        placeholder="Nome do grupo (ex.: Calda extra)"
                        className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold text-ink focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeAddonGroup(gIdx)}
                        className="cursor-pointer rounded-lg p-1.5 text-muted hover:text-danger"
                        aria-label="Remover grupo"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {group.items.map((item, iIdx) => (
                        <div
                          key={item.id}
                          className="grid grid-cols-[1fr_110px_auto] items-center gap-2"
                        >
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              setAddonGroups((prev) =>
                                prev.map((g, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...g,
                                        items: g.items.map((it, k) =>
                                          k === iIdx
                                            ? { ...it, name: e.target.value }
                                            : it
                                        ),
                                      }
                                    : g
                                )
                              )
                            }
                            placeholder="Nome da opção"
                            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.price}
                            onChange={(e) =>
                              setAddonGroups((prev) =>
                                prev.map((g, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...g,
                                        items: g.items.map((it, k) =>
                                          k === iIdx
                                            ? {
                                                ...it,
                                                price: Number(e.target.value) || 0,
                                              }
                                            : it
                                        ),
                                      }
                                    : g
                                )
                              )
                            }
                            placeholder="R$"
                            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAddonGroups((prev) =>
                                prev.map((g, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...g,
                                        items: g.items.filter(
                                          (_, k) => k !== iIdx
                                        ),
                                      }
                                    : g
                                )
                              )
                            }
                            className="cursor-pointer p-1 text-muted hover:text-danger"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => addAddonItem(gIdx)}
                      className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                    >
                      + Adicionar opção
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "fiscal" && (
            <div className="space-y-4">
              <p className="rounded-xl border border-border bg-bg/60 p-3 text-xs leading-relaxed text-muted">
                Estes códigos serão enviados automaticamente quando você emitir a{" "}
                <strong className="text-ink">NFC-e (SEFAZ-RJ)</strong> no fechamento da venda. Confirme o padrão com o contador antes de ativar em produção.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    NCM
                  </label>
                  <input
                    type="text"
                    value={ncm}
                    onChange={(e) => setNcm(e.target.value)}
                    placeholder="19059090"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    CFOP
                  </label>
                  <input
                    type="text"
                    value={cfop}
                    onChange={(e) => setCfop(e.target.value)}
                    placeholder="5102"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    CSOSN / CST
                  </label>
                  <input
                    type="text"
                    value={csosn}
                    onChange={(e) => setCsosn(e.target.value)}
                    placeholder="102"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    CEST (se aplicável)
                  </label>
                  <input
                    type="text"
                    value={cest}
                    onChange={(e) => setCest(e.target.value)}
                    placeholder="Opcional"
                    className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-sm text-ink focus:border-primary focus:bg-surface focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger">
              {error}
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-bg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isNew ? "Criar Produto" : "Salvar Alterações"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
