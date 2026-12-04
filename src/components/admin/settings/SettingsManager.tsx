"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
  UserCog,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { formatBRL } from "@/lib/utils";
import type {
  DeliveryDistanceTier,
  FreightPricingMode,
  OperatorProfile,
  StoreSettings,
  UserRole,
} from "@/types/database";

interface SettingsManagerProps {
  initialOperators: OperatorProfile[];
  initialStore: StoreSettings;
  initialTiers: DeliveryDistanceTier[];
  currentAdminId: string;
}

interface EditableTierRow {
  localKey: string;
  id?: string;
  label: string;
  minKm: string;
  maxKm: string;
  fee: string;
  estimatedMinutes: string;
  active: boolean;
}

function toEditableTiers(tiers: DeliveryDistanceTier[]): EditableTierRow[] {
  return [...tiers]
    .sort((a, b) => a.min_km - b.min_km || a.max_km - b.max_km)
    .map((t, idx) => ({
      localKey: t.id || `tier-${idx}-${Date.now()}`,
      id: t.id,
      label: t.label,
      minKm: String(t.min_km),
      maxKm: String(t.max_km),
      fee: String(t.fee),
      estimatedMinutes: String(t.estimated_minutes),
      active: t.active,
    }));
}

export function SettingsManager({
  initialOperators,
  initialStore,
  initialTiers,
  currentAdminId,
}: SettingsManagerProps) {
  const [tab, setTab] = useState<"operators" | "store" | "delivery">("operators");
  const [operators, setOperators] = useState<OperatorProfile[]>(initialOperators);
  const [store, setStore] = useState<StoreSettings>(initialStore);

  // Operator Create/Edit Modal
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingOp, setEditingOp] = useState<OperatorProfile | null>(null);
  const [opName, setOpName] = useState("");
  const [opEmail, setOpEmail] = useState("");
  const [opRole, setOpRole] = useState<UserRole>("operator");
  const [opActive, setOpActive] = useState(true);
  const [opPassword, setOpPassword] = useState("");
  const [savingOp, setSavingOp] = useState(false);

  // Delete Operator Modal
  const [deleteOpTarget, setDeleteOpTarget] = useState<OperatorProfile | null>(
    null
  );
  const [deletingOp, setDeletingOp] = useState(false);

  // Store Form State
  const [storeName, setStoreName] = useState(initialStore.store_name);
  const [phone, setPhone] = useState(initialStore.phone);
  const [whatsapp, setWhatsapp] = useState(initialStore.whatsapp);
  const [pixKey, setPixKey] = useState(initialStore.pix_key);
  const [pixReceiver, setPixReceiver] = useState(
    initialStore.pix_receiver_name
  );
  const [minOrder, setMinOrder] = useState(
    String(initialStore.min_order_value)
  );
  const [openOverride, setOpenOverride] = useState<"auto" | "open" | "closed">(
    initialStore.is_open_override === true
      ? "open"
      : initialStore.is_open_override === false
      ? "closed"
      : "auto"
  );
  const [savingStore, setSavingStore] = useState(false);

  // Delivery / Freight Settings State
  const [freightMode, setFreightMode] = useState<FreightPricingMode>(
    initialStore.freight_pricing_mode ?? "tiers"
  );
  const [pricePerKm, setPricePerKm] = useState(
    String(initialStore.freight_price_per_km ?? 3.5)
  );
  const [minFreightFee, setMinFreightFee] = useState(
    String(initialStore.freight_min_fee ?? 5)
  );
  const [maxFreightKm, setMaxFreightKm] = useState(
    String(initialStore.freight_max_km ?? 10)
  );
  const [baseDeliveryMin, setBaseDeliveryMin] = useState(
    String(initialStore.freight_estimated_base_minutes ?? 25)
  );
  const [tiers, setTiers] = useState<EditableTierRow[]>(() =>
    toEditableTiers(initialTiers)
  );
  const [savingDelivery, setSavingDelivery] = useState(false);

  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  function notify(message: string, tone: "success" | "error" = "success") {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((cur) => (cur?.message === message ? null : cur));
    }, 3800);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModalMode(null);
        setDeleteOpTarget(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openCreateModal() {
    setModalMode("create");
    setEditingOp(null);
    setOpName("");
    setOpEmail("");
    setOpRole("operator");
    setOpActive(true);
    setOpPassword("");
  }

  function openEditModal(op: OperatorProfile) {
    setModalMode("edit");
    setEditingOp(op);
    setOpName(op.full_name);
    setOpEmail(op.email);
    setOpRole(op.role);
    setOpActive(op.active);
    setOpPassword("");
  }

  async function handleSaveOperator(e: React.FormEvent) {
    e.preventDefault();
    setSavingOp(true);
    try {
      if (modalMode === "create") {
        const res = await fetch("/api/admin/operators", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: opName.trim(),
            email: opEmail.trim(),
            password: opPassword,
            role: opRole,
          }),
        });
        const data = (await res.json()) as {
          operator?: OperatorProfile;
          error?: string;
        };
        if (!res.ok || !data.operator) {
          notify(data.error ?? "Erro ao criar operador.", "error");
          return;
        }
        setOperators((prev) => [...prev, data.operator!]);
        setModalMode(null);
        notify(`Operador "${data.operator.full_name}" criado com sucesso!`);
      } else if (modalMode === "edit" && editingOp) {
        const res = await fetch(`/api/admin/operators/${editingOp.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: opName.trim(),
            email: opEmail.trim(),
            role: opRole,
            active: opActive,
            new_password: opPassword.trim() || undefined,
          }),
        });
        const data = (await res.json()) as {
          operator?: OperatorProfile;
          error?: string;
        };
        if (!res.ok || !data.operator) {
          notify(data.error ?? "Erro ao atualizar operador.", "error");
          return;
        }
        setOperators((prev) =>
          prev.map((o) => (o.id === data.operator!.id ? data.operator! : o))
        );
        setModalMode(null);
        notify(`Dados de "${data.operator.full_name}" atualizados.`);
      }
    } finally {
      setSavingOp(false);
    }
  }

  async function handleQuickToggleActive(op: OperatorProfile) {
    if (op.id === currentAdminId) return;
    const res = await fetch(`/api/admin/operators/${op.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: op.full_name,
        email: op.email,
        role: op.role,
        active: !op.active,
      }),
    });
    const data = (await res.json()) as {
      operator?: OperatorProfile;
      error?: string;
    };
    if (!res.ok || !data.operator) {
      notify(data.error ?? "Erro ao alterar status do operador.", "error");
      return;
    }
    setOperators((prev) =>
      prev.map((o) => (o.id === data.operator!.id ? data.operator! : o))
    );
    notify(
      `${op.full_name} agora está ${data.operator.active ? "Ativo" : "Pausado"}.`
    );
  }

  async function handleConfirmDeleteOperator() {
    if (!deleteOpTarget) return;
    setDeletingOp(true);
    try {
      const res = await fetch(`/api/admin/operators/${deleteOpTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(data.error ?? "Erro ao excluir operador.", "error");
        return;
      }
      const removedName = deleteOpTarget.full_name;
      setOperators((prev) => prev.filter((o) => o.id !== deleteOpTarget.id));
      setDeleteOpTarget(null);
      notify(`Operador "${removedName}" removido do acesso.`);
    } finally {
      setDeletingOp(false);
    }
  }

  async function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    setSavingStore(true);
    try {
      const overrideValue =
        openOverride === "open"
          ? true
          : openOverride === "closed"
          ? false
          : null;
      const res = await fetch("/api/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_name: storeName.trim(),
          phone: phone.trim(),
          whatsapp: whatsapp.trim(),
          pix_key: pixKey.trim(),
          pix_receiver_name: pixReceiver.trim(),
          min_order_value: Math.max(
            0,
            Number(minOrder.replace(",", ".")) || 0
          ),
          is_open_override: overrideValue,
        }),
      });
      const data = (await res.json()) as {
        store?: StoreSettings;
        error?: string;
      };
      if (!res.ok || !data.store) {
        notify(data.error ?? "Erro ao salvar configurações.", "error");
        return;
      }
      setStore(data.store);
      notify("Configurações da loja atualizadas com sucesso!");
    } finally {
      setSavingStore(false);
    }
  }

  function parseDecimal(val: string, fallback = 0): number {
    const num = Number(val.replace(",", "."));
    return Number.isFinite(num) ? num : fallback;
  }

  function handleAddTier() {
    const lastMax =
      tiers.length > 0
        ? Math.max(...tiers.map((t) => parseDecimal(t.maxKm, 0)))
        : -0.1;
    const nextMin = tiers.length === 0 ? 0 : Number((lastMax + 0.1).toFixed(1));
    const nextMax = Number((nextMin === 0 ? 1 : nextMin + 2).toFixed(1));
    const suggestedFee =
      tiers.length === 0
        ? 5
        : Number(
            (parseDecimal(tiers[tiers.length - 1]?.fee ?? "5", 5) + 3).toFixed(2)
          );
    setTiers((prev) => [
      ...prev,
      {
        localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: `De ${String(nextMin).replace(".", ",")} a ${String(nextMax).replace(".", ",")} km`,
        minKm: String(nextMin),
        maxKm: String(nextMax),
        fee: String(suggestedFee),
        estimatedMinutes: String(25 + prev.length * 10),
        active: true,
      },
    ]);
  }

  function handleApplySuggestedRanges() {
    setTiers([
      {
        localKey: `preset-1-${Date.now()}`,
        label: "Até 1 km (Região próxima)",
        minKm: "0",
        maxKm: "1",
        fee: "5",
        estimatedMinutes: "20",
        active: true,
      },
      {
        localKey: `preset-2-${Date.now()}`,
        label: "De 1,1 a 3 km",
        minKm: "1.1",
        maxKm: "3",
        fee: "8",
        estimatedMinutes: "30",
        active: true,
      },
      {
        localKey: `preset-3-${Date.now()}`,
        label: "De 3,1 a 6 km",
        minKm: "3.1",
        maxKm: "6",
        fee: "11",
        estimatedMinutes: "45",
        active: true,
      },
      {
        localKey: `preset-4-${Date.now()}`,
        label: "De 6,1 a 10 km",
        minKm: "6.1",
        maxKm: "10",
        fee: "15",
        estimatedMinutes: "60",
        active: true,
      },
    ]);
    notify("Modelo sugerido (0–1, 1,1–3, 3,1–6, 6,1–10 km) preenchido. Clique em Salvar para aplicar.");
  }

  async function handleSaveDelivery(e: React.FormEvent) {
    e.preventDefault();
    setSavingDelivery(true);
    try {
      const payload = {
        freight_pricing_mode: freightMode,
        freight_price_per_km: Math.max(0, parseDecimal(pricePerKm, 3.5)),
        freight_min_fee: Math.max(0, parseDecimal(minFreightFee, 0)),
        freight_max_km: Math.max(0.5, parseDecimal(maxFreightKm, 10)),
        freight_estimated_base_minutes: Math.max(
          5,
          Math.round(parseDecimal(baseDeliveryMin, 25))
        ),
        tiers: tiers.map((t) => ({
          id: t.id,
          label:
            t.label.trim() ||
            `De ${t.minKm.replace(".", ",")} a ${t.maxKm.replace(".", ",")} km`,
          min_km: Math.max(0, parseDecimal(t.minKm, 0)),
          max_km: Math.max(0.1, parseDecimal(t.maxKm, 1)),
          fee: Math.max(0, parseDecimal(t.fee, 0)),
          estimated_minutes: Math.max(
            5,
            Math.round(parseDecimal(t.estimatedMinutes, 35))
          ),
          active: t.active,
        })),
      };

      const res = await fetch("/api/admin/delivery-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        store?: StoreSettings;
        tiers?: DeliveryDistanceTier[];
        error?: string;
      };
      if (!res.ok || !data.store) {
        notify(data.error ?? "Erro ao salvar regras de frete por KM.", "error");
        return;
      }
      setStore(data.store);
      if (data.tiers) setTiers(toEditableTiers(data.tiers));
      notify("Regras de entrega e frete por KM atualizadas com sucesso!");
    } finally {
      setSavingDelivery(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">
            Configurações & Operadores
          </h1>
          <p className="text-sm text-muted">
            Gerencie usuários do caixa/PDV, senhas, chave Pix e funcionamento da loja.
          </p>
        </div>

        {tab === "operators" && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo Operador
          </button>
        )}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Seções de configuração"
        className="flex flex-wrap gap-2 border-b border-border pb-2.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "operators"}
          onClick={() => setTab("operators")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "operators"
              ? "bg-ink text-[#F9F2EA]"
              : "border border-border bg-surface text-muted hover:text-ink"
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          Operadores de Caixa ({operators.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "store"}
          onClick={() => setTab("store")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "store"
              ? "bg-ink text-[#F9F2EA]"
              : "border border-border bg-surface text-muted hover:text-ink"
          }`}
        >
          <Store className="h-4 w-4" aria-hidden="true" />
          Dados da Loja, Pix & Status
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "delivery"}
          onClick={() => setTab("delivery")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === "delivery"
              ? "bg-ink text-[#F9F2EA]"
              : "border border-border bg-surface text-muted hover:text-ink"
          }`}
        >
          <Truck className="h-4 w-4" aria-hidden="true" />
          Entrega & Frete por KM
        </button>
      </div>

      {tab === "operators" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-4 text-xs text-muted">
            <strong className="text-ink">Permissões (RBAC):</strong>{" "}
            <span className="font-semibold text-brand-deep">Administrador</span>{" "}
            acessa todo o sistema (custos, categorias, campanhas, relatórios e
            operadores).{" "}
            <span className="font-semibold text-ink">Operador</span> opera PDV,
            Pedidos, Caixa e pausa/ativa produtos no cardápio — sem visualizar
            custos nem excluir usuários.
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <ul className="divide-y divide-border">
              {operators.map((op) => {
                const isSelf = op.id === currentAdminId;
                return (
                  <li
                    key={op.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-ink">
                          {op.full_name}
                        </p>
                        {isSelf && (
                          <span className="rounded-full bg-[#F3E8CE] px-2 py-0.5 text-[10px] font-bold text-accent-ink">
                            Você (Logado)
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            op.role === "admin"
                              ? "bg-brand-deep text-[#F3E8CE]"
                              : "bg-bg text-ink"
                          }`}
                        >
                          {op.role === "admin" ? (
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <UserCog className="h-3 w-3" aria-hidden="true" />
                          )}
                          {op.role === "admin" ? "Administrador" : "Operador"}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            op.active
                              ? "bg-[#E8F5E9] text-success-ink"
                              : "bg-[#FEF3C7] text-warning-ink"
                          }`}
                        >
                          {op.active ? "Ativo" : "Pausado"}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-muted">
                        {op.email}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleQuickToggleActive(op)}
                          className="cursor-pointer rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary"
                        >
                          {op.active ? "Pausar Acesso" : "Reativar Acesso"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(op)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-bg px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Editar / Senha
                      </button>
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => setDeleteOpTarget(op)}
                        title={
                          isSelf
                            ? "Você não pode excluir o usuário atualmente logado"
                            : `Excluir ${op.full_name}`
                        }
                        aria-label={`Excluir operador ${op.full_name}`}
                        className="cursor-pointer rounded-xl p-2 text-muted hover:bg-[#FEE2E2] hover:text-danger disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSaveStore}
          className="space-y-5 rounded-2xl border border-border bg-surface p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="store-name"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Nome da Loja
              </label>
              <input
                id="store-name"
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="store-open-override"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Controle de Funcionamento (Catálogo)
              </label>
              <select
                id="store-open-override"
                value={openOverride}
                onChange={(e) =>
                  setOpenOverride(
                    e.target.value as "auto" | "open" | "closed"
                  )
                }
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-primary"
              >
                <option value="auto">Automático (pelo horário cadastrado)</option>
                <option value="open">Forçar Loja Aberta Agora</option>
                <option value="closed">Pausar Loja Temporariamente</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="store-phone"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Telefone exibido
              </label>
              <input
                id="store-phone"
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="store-whatsapp"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                WhatsApp (DDI + DDD + Número)
              </label>
              <input
                id="store-whatsapp"
                type="text"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="store-pix-key"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Chave Pix Oficial (Copia e Cola / Natal)
              </label>
              <input
                id="store-pix-key"
                type="text"
                required
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="store-pix-receiver"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Nome Recebedor Pix
              </label>
              <input
                id="store-pix-receiver"
                type="text"
                required
                value={pixReceiver}
                onChange={(e) => setPixReceiver(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="store-min-order"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Pedido Mínimo Delivery (R$)
              </label>
              <input
                id="store-min-order"
                type="text"
                required
                value={minOrder}
                onChange={(e) => setMinOrder(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div className="rounded-xl border border-border bg-bg/50 p-3 text-xs text-muted">
              <p className="font-bold text-ink">Dados Fiscais (SEFAZ-RJ)</p>
              <p className="mt-1 font-mono">
                CNPJ {store.cnpj} · IE {store.ie}
              </p>
              <p className="mt-0.5">{store.address}</p>
            </div>
          </div>

          <div className="flex justify-end border-t border-border pt-4">
            <button
              type="submit"
              disabled={savingStore}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-deep disabled:opacity-60"
            >
              {savingStore && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Salvar Configurações da Loja
            </button>
          </div>
        </form>
      )}

      {tab === "delivery" && (
        <form
          onSubmit={handleSaveDelivery}
          className="space-y-5 rounded-2xl border border-border bg-surface p-6"
        >
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              Escolha como o frete do catálogo online será calculado
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFreightMode("per_km")}
                className={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                  freightMode === "per_km"
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "border-border bg-bg/40 hover:border-primary/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-brand-deep">
                    <Navigation className="h-4 w-4 text-primary" aria-hidden="true" />
                    Opção 1 · Valor por 1 KM
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      freightMode === "per_km"
                        ? "bg-primary text-white"
                        : "bg-bg text-muted"
                    }`}
                  >
                    {freightMode === "per_km" ? "Ativo" : "Selecionar"}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  Você define quanto custa 1 km (ex.: R$ 3,50/km) e o sistema
                  calcula automaticamente multiplicando pela distância do
                  cliente.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFreightMode("tiers")}
                className={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                  freightMode === "tiers"
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "border-border bg-bg/40 hover:border-primary/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-brand-deep">
                    <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                    Opção 2 · Faixas de Distância (Ranges)
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      freightMode === "tiers"
                        ? "bg-primary text-white"
                        : "bg-bg text-muted"
                    }`}
                  >
                    {freightMode === "tiers" ? "Ativo" : "Selecionar"}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  Você define faixas com valor fixo (ex.: 0 a 1 km = R$ 5,00 ·
                  1,1 a 3 km = R$ 8,00 · 3,1 a 6 km = R$ 11,00).
                </p>
              </button>
            </div>
          </div>

          {freightMode === "per_km" ? (
            <div className="space-y-4 rounded-2xl border border-border bg-bg/40 p-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="freight-price-km"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Valor de 1 KM (R$) *
                  </label>
                  <input
                    id="freight-price-km"
                    type="text"
                    required
                    value={pricePerKm}
                    onChange={(e) => setPricePerKm(e.target.value)}
                    placeholder="3.50"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="freight-min-fee"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Taxa Mínima (R$)
                  </label>
                  <input
                    id="freight-min-fee"
                    type="text"
                    required
                    value={minFreightFee}
                    onChange={(e) => setMinFreightFee(e.target.value)}
                    placeholder="5.00"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
                  />
                  <p className="mt-1 text-[11px] text-muted">
                    Use 0 para cobrar apenas KM × distância.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="freight-max-km"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Raio Máximo (km) *
                  </label>
                  <input
                    id="freight-max-km"
                    type="text"
                    required
                    value={maxFreightKm}
                    onChange={(e) => setMaxFreightKm(e.target.value)}
                    placeholder="10"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="freight-base-min"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Tempo Base (min)
                  </label>
                  <input
                    id="freight-base-min"
                    type="text"
                    required
                    value={baseDeliveryMin}
                    onChange={(e) => setBaseDeliveryMin(e.target.value)}
                    placeholder="25"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface p-3.5">
                <p className="text-xs font-bold text-brand-deep">
                  Simulação em tempo real (com sua configuração acima)
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-4">
                  {[0.8, 1.5, 3.0, 6.0].map((sampleKm) => {
                    const rate = Math.max(0, parseDecimal(pricePerKm, 3.5));
                    const minVal = Math.max(0, parseDecimal(minFreightFee, 0));
                    const simFee = Math.max(minVal, sampleKm * rate);
                    return (
                      <div
                        key={sampleKm}
                        className="rounded-lg border border-border bg-bg/50 px-3 py-2 text-xs"
                      >
                        <p className="text-muted">
                          Cliente a {String(sampleKm).replace(".", ",")} km
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-ink">
                          {formatBRL(simFee)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-border bg-bg/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  Configure os intervalos de distância em KM (ex.:{" "}
                  <strong className="text-ink">0 a 1</strong>,{" "}
                  <strong className="text-ink">1,1 a 3</strong>,{" "}
                  <strong className="text-ink">3,1 a 6</strong>).
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleApplySuggestedRanges}
                    className="cursor-pointer rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary"
                  >
                    Modelo 0–1 / 1,1–3 / 3,1–6 / 6,1–10 km
                  </button>
                  <button
                    type="button"
                    onClick={handleAddTier}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-deep"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Adicionar Faixa
                  </button>
                </div>
              </div>

              {tiers.length === 0 ? (
                <div className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted">
                  Nenhuma faixa cadastrada. Clique em{" "}
                  <strong>Adicionar Faixa</strong> ou no modelo sugerido acima.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {tiers.map((tier, idx) => (
                    <div
                      key={tier.localKey}
                      className="grid gap-2.5 rounded-xl border border-border bg-surface p-3 md:grid-cols-[minmax(0,1.6fr)_85px_85px_95px_85px_auto_auto] md:items-end"
                    >
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          Nome / Rótulo da faixa #{idx + 1}
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.label}
                          onChange={(e) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.localKey === tier.localKey
                                  ? { ...row, label: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="Ex.: De 0 a 1 km"
                          className="w-full rounded-lg border border-border bg-bg/50 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-primary"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          De (km)
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.minKm}
                          onChange={(e) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.localKey === tier.localKey
                                  ? { ...row, minKm: e.target.value }
                                  : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-border bg-bg/50 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-primary"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          Até (km)
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.maxKm}
                          onChange={(e) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.localKey === tier.localKey
                                  ? { ...row, maxKm: e.target.value }
                                  : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-border bg-bg/50 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-primary"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          Frete (R$)
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.fee}
                          onChange={(e) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.localKey === tier.localKey
                                  ? { ...row, fee: e.target.value }
                                  : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-border bg-bg/50 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-primary"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-muted">
                          Prazo (min)
                        </label>
                        <input
                          type="text"
                          required
                          value={tier.estimatedMinutes}
                          onChange={(e) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.localKey === tier.localKey
                                  ? { ...row, estimatedMinutes: e.target.value }
                                  : row
                              )
                            )
                          }
                          className="w-full rounded-lg border border-border bg-bg/50 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-primary"
                        />
                      </div>

                      <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={tier.active}
                          onChange={(e) =>
                            setTiers((prev) =>
                              prev.map((row) =>
                                row.localKey === tier.localKey
                                  ? { ...row, active: e.target.checked }
                                  : row
                              )
                            )
                          }
                          className="accent-primary"
                        />
                        Ativa
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setTiers((prev) =>
                            prev.filter((row) => row.localKey !== tier.localKey)
                          )
                        }
                        aria-label={`Remover faixa ${tier.label}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-[#FEE2E2] hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end border-t border-border pt-4">
            <button
              type="submit"
              disabled={savingDelivery}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-deep disabled:opacity-60"
            >
              {savingDelivery && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Salvar Regras de Entrega
            </button>
          </div>
        </form>
      )}

      {/* Create / Edit Operator Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !savingOp && setModalMode(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="op-modal-title"
            onSubmit={handleSaveOperator}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2
                id="op-modal-title"
                className="font-display text-2xl font-bold text-ink"
              >
                {modalMode === "create"
                  ? "Novo Operador de Caixa"
                  : `Editar · ${editingOp?.full_name}`}
              </h2>
              <button
                type="button"
                disabled={savingOp}
                onClick={() => setModalMode(null)}
                aria-label="Fechar formulário de operador"
                className="cursor-pointer rounded-lg p-1 text-muted hover:bg-bg hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="op-full-name"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Nome do operador *
                </label>
                <input
                  id="op-full-name"
                  type="text"
                  required
                  value={opName}
                  onChange={(e) => setOpName(e.target.value)}
                  placeholder="Ex.: Mariana (Caixa Noite)"
                  className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="op-email"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  E-mail de acesso *
                </label>
                <input
                  id="op-email"
                  type="email"
                  required
                  value={opEmail}
                  onChange={(e) => setOpEmail(e.target.value)}
                  placeholder="nome@familiadopudim.com.br"
                  className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="op-role"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Perfil de Acesso *
                </label>
                <select
                  id="op-role"
                  value={opRole}
                  disabled={editingOp?.id === currentAdminId}
                  onChange={(e) => setOpRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-primary disabled:opacity-60"
                >
                  <option value="operator">
                    Operador (PDV, Pedidos, Caixa e Pausar Cardápio)
                  </option>
                  <option value="admin">
                    Administrador (Acesso total + Custos + Relatórios)
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="op-password"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink"
                >
                  <KeyRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {modalMode === "create"
                    ? "Senha inicial * (mín. 6 caracteres)"
                    : "Nova senha (deixe em branco para manter a atual)"}
                </label>
                <input
                  id="op-password"
                  type="password"
                  required={modalMode === "create"}
                  minLength={modalMode === "create" ? 6 : undefined}
                  value={opPassword}
                  onChange={(e) => setOpPassword(e.target.value)}
                  placeholder={
                    modalMode === "create" ? "Mínimo 6 caracteres" : "••••••••"
                  }
                  className="w-full rounded-xl border border-border bg-bg/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-primary"
                />
              </div>

              {modalMode === "edit" && editingOp?.id !== currentAdminId && (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={opActive}
                    onChange={(e) => setOpActive(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Acesso ativo ao painel e PDV
                </label>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                disabled={savingOp}
                onClick={() => setModalMode(null)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingOp}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white hover:bg-brand-deep disabled:opacity-60"
              >
                {savingOp && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                {modalMode === "create" ? "Criar Operador" : "Salvar Alterações"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Operator Confirmation Modal */}
      {deleteOpTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => !deletingOp && setDeleteOpTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="op-delete-modal-title"
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="op-delete-modal-title"
              className="font-display text-2xl font-bold text-ink"
            >
              Remover Operador
            </h2>
            <p className="mt-2 text-sm text-muted">
              Tem certeza que deseja remover{" "}
              <strong className="text-ink">{deleteOpTarget.full_name}</strong> (
              <span className="font-mono text-xs">{deleteOpTarget.email}</span>)?
            </p>
            <p className="mt-2 rounded-xl bg-bg p-3 text-xs text-muted">
              O acesso desta conta será encerrado imediatamente, preservando
              100% do histórico de caixas e pedidos anteriores no banco.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingOp}
                onClick={() => setDeleteOpTarget(null)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingOp}
                onClick={() => void handleConfirmDeleteOperator()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-danger px-4 py-2 text-xs font-bold text-white hover:bg-[#9F1D1D] disabled:opacity-60"
              >
                {deletingOp && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Confirmar Remoção
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${
            toast.tone === "error"
              ? "border-danger/30 bg-surface text-danger"
              : "border-success/30 bg-surface text-success-ink"
          }`}
        >
          {toast.tone === "error" ? (
            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-ink">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
