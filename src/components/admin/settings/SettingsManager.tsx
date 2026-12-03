"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  UserCog,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type { OperatorProfile, StoreSettings, UserRole } from "@/types/database";

interface SettingsManagerProps {
  initialOperators: OperatorProfile[];
  initialStore: StoreSettings;
  currentAdminId: string;
}

export function SettingsManager({
  initialOperators,
  initialStore,
  currentAdminId,
}: SettingsManagerProps) {
  const [tab, setTab] = useState<"operators" | "store">("operators");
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
