"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  History,
  Lock,
  Printer,
  Unlock,
  Vault,
  X,
} from "lucide-react";
import { CashRegisterReceiptModal } from "@/components/admin/Receipt80mm";
import { formatBRL } from "@/lib/utils";
import type {
  CashMovementType,
  CashPaymentMethod,
  CashRegister,
  CashRegisterWithDetails,
  StoreSettings,
} from "@/types/database";

interface CashRegisterClientProps {
  initialOpenRegister: CashRegisterWithDetails | null;
  initialRecentRegisters: CashRegister[];
  store: StoreSettings;
}

const MOVEMENT_TYPE_LABEL: Record<CashMovementType, string> = {
  sale: "Venda",
  supply: "Suprimento",
  bleed: "Sangria",
  expense: "Despesa",
};

const PAYMENT_LABEL: Record<CashPaymentMethod, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  credito: "Cartão Crédito",
  debito: "Cartão Débito",
  outros: "Outros",
};

export function CashRegisterClient({
  initialOpenRegister,
  initialRecentRegisters,
  store,
}: CashRegisterClientProps) {
  const [openRegister, setOpenRegister] = useState(initialOpenRegister);
  const [recentRegisters, setRecentRegisters] = useState(initialRecentRegisters);
  const [activeTab, setActiveTab] = useState<"current" | "history">("current");

  // Open Register Form
  const [openingBalanceInput, setOpeningBalanceInput] = useState("50,00");
  const [openingNote, setOpeningNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Movement Modal
  const [movementModalType, setMovementModalType] = useState<
    "supply" | "bleed" | "expense" | null
  >(null);
  const [movAmount, setMovAmount] = useState("");
  const [movMethod, setMovMethod] = useState<CashPaymentMethod>("dinheiro");
  const [movDescription, setMovDescription] = useState("");

  // Close Modal
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [reportedBalanceInput, setReportedBalanceInput] = useState("");

  // Receipt Modal
  const [printRegister, setPrintRegister] =
    useState<CashRegisterWithDetails | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMovementModalType(null);
        setCloseModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function refreshCashState() {
    const res = await fetch("/api/admin/cash-register", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setOpenRegister(json.openRegister ?? null);
    setRecentRegisters(json.recentRegisters ?? []);
  }

  async function handleOpenRegister(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const amount = Math.max(
        0,
        Number(openingBalanceInput.replace(",", ".")) || 0
      );
      const res = await fetch("/api/admin/cash-register/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          opening_balance: amount,
          opening_note: openingNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao abrir caixa.");
        return;
      }
      setOpeningNote("");
      await refreshCashState();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!movementModalType || !openRegister) return;
    setBusy(true);
    setError(null);
    try {
      const amount = Number(movAmount.replace(",", ".")) || 0;
      const res = await fetch("/api/admin/cash-register/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          register_id: openRegister.id,
          type: movementModalType,
          payment_method: movMethod,
          amount,
          description: movDescription.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao registrar lançamento.");
        return;
      }
      setMovementModalType(null);
      setMovAmount("");
      setMovDescription("");
      await refreshCashState();
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!openRegister) return;
    setBusy(true);
    setError(null);
    try {
      const reported = Math.max(
        0,
        Number(reportedBalanceInput.replace(",", ".")) || 0
      );
      const res = await fetch("/api/admin/cash-register/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          register_id: openRegister.id,
          reported_balance: reported,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao fechar caixa.");
        return;
      }
      setCloseModalOpen(false);
      setReportedBalanceInput("");
      setPrintRegister(json.register as CashRegisterWithDetails);
      await refreshCashState();
    } finally {
      setBusy(false);
    }
  }

  const reportedNum = Number(reportedBalanceInput.replace(",", ".")) || 0;
  const closeDiff = openRegister
    ? Number(
        (reportedNum - openRegister.summary.expected_cash_balance).toFixed(2)
      )
    : 0;

  return (
    <>
      <div className="no-print space-y-4">
        {/* Compact Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold leading-tight text-ink sm:text-3xl">
                Controle de Caixa
              </h1>
              <p className="text-xs text-muted">
                {openRegister
                  ? `Caixa #${openRegister.code} aberto por ${openRegister.opened_by_name} às ${new Date(
                      openRegister.opened_at
                    ).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "America/Sao_Paulo",
                    })}`
                  : "Abertura, suprimentos, sangrias, despesas e fechamento conferido."}
              </p>
            </div>
            {openRegister && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-[#E8F5E9] px-3 py-1 text-xs font-bold text-success-ink">
                <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                Aberto
              </span>
            )}
          </div>

          {openRegister && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMovMethod("dinheiro");
                  setMovementModalType("supply");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-bold text-success-ink hover:bg-[#E8F5E9]"
              >
                <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />+ Suprimento
              </button>
              <button
                type="button"
                onClick={() => {
                  setMovMethod("dinheiro");
                  setMovementModalType("bleed");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-bold text-warning-ink hover:bg-[#FEF3C7]"
              >
                <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />− Sangria
              </button>
              <button
                type="button"
                onClick={() => {
                  setMovMethod("dinheiro");
                  setMovementModalType("expense");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-bold text-danger hover:bg-[#FEE2E2]"
              >
                <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />− Despesa
              </button>
              <button
                type="button"
                onClick={() => setPrintRegister(openRegister)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-deep"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Imprimir 80mm
              </button>
              <button
                type="button"
                onClick={() => {
                  setReportedBalanceInput(
                    openRegister.summary.expected_cash_balance.toFixed(2)
                  );
                  setCloseModalOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-3 py-1.5 text-xs font-bold text-[#F3E8CE] hover:bg-brand-deep"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Fechar Caixa
              </button>
            </div>
          )}
        </div>

        {/* Accessible Tabs (keeps history out of main PC viewport) */}
        <div
          role="tablist"
          aria-label="Seções do controle de caixa"
          className="flex items-center gap-2 border-b border-border pb-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "current"}
            onClick={() => setActiveTab("current")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === "current"
                ? "bg-ink text-[#F9F2EA]"
                : "border border-border bg-surface text-muted hover:text-ink"
            }`}
          >
            <Vault className="h-3.5 w-3.5" aria-hidden="true" />
            Caixa Atual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === "history"
                ? "bg-ink text-[#F9F2EA]"
                : "border border-border bg-surface text-muted hover:text-ink"
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Histórico de Caixas ({recentRegisters.length})
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-danger/30 bg-[#FEE2E2] px-4 py-2.5 text-xs font-semibold text-danger"
          >
            {error}
          </div>
        )}

        {activeTab === "current" ? (
          !openRegister ? (
            <form
              onSubmit={handleOpenRegister}
              className="mx-auto max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3E8CE] text-primary">
                  <Unlock className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold text-ink">
                    Abrir Novo Caixa
                  </h2>
                  <p className="text-xs text-muted">
                    Informe o troco inicial em dinheiro para começar o turno.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="cash-opening-balance"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Saldo Inicial em Dinheiro (R$)
                  </label>
                  <input
                    id="cash-opening-balance"
                    type="text"
                    required
                    value={openingBalanceInput}
                    onChange={(e) => setOpeningBalanceInput(e.target.value)}
                    className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 font-mono text-base font-bold outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cash-opening-note"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Observação de Abertura (opcional)
                  </label>
                  <input
                    id="cash-opening-note"
                    type="text"
                    value={openingNote}
                    onChange={(e) => setOpeningNote(e.target.value)}
                    placeholder="Ex: Turno manhã · Fundo de troco conferido"
                    className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-white hover:bg-brand-deep disabled:opacity-50"
                >
                  <Vault className="h-4 w-4" aria-hidden="true" />
                  {busy ? "Abrindo..." : "Abrir Caixa Agora"}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Compact 4-KPI Grid (fits 1280px+ cleanly) */}
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <div className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-[11px] font-semibold text-muted">
                    Saldo Inicial
                  </p>
                  <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-ink xl:text-xl">
                    {formatBRL(openRegister.summary.opening_balance)}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-[11px] font-semibold text-muted">
                    Entradas (Vendas + Supr.)
                  </p>
                  <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-success-ink xl:text-xl">
                    {formatBRL(openRegister.summary.total_inflows)}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-[11px] font-semibold text-muted">
                    Saídas (Sangrias / Desp.)
                  </p>
                  <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-danger xl:text-xl">
                    {formatBRL(openRegister.summary.total_outflows)}
                  </p>
                </div>
                <div className="rounded-xl border border-accent bg-surface px-4 py-3">
                  <p className="text-[11px] font-semibold text-accent-ink">
                    Dinheiro em Gaveta (Esp.)
                  </p>
                  <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-brand-deep xl:text-xl">
                    {formatBRL(openRegister.summary.expected_cash_balance)}
                  </p>
                </div>
              </div>

              {/* 2-Column Movements & Breakdown (PC-sized scrollable list) */}
              <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="min-w-0 rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-ink">
                      Movimentações do Turno ({openRegister.movements.length})
                    </h2>
                    {openRegister.opening_note && (
                      <span className="truncate text-xs italic text-muted">
                        {openRegister.opening_note}
                      </span>
                    )}
                  </div>

                  {openRegister.movements.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted">
                      Nenhuma venda ou lançamento registrado ainda neste caixa.
                    </p>
                  ) : (
                    <div className="mt-3 max-h-[calc(100vh-19.5rem)] space-y-2 overflow-y-auto pr-1">
                      {openRegister.movements.map((mov) => {
                        const isOut =
                          mov.type === "bleed" || mov.type === "expense";
                        return (
                          <div
                            key={mov.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-bg px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-ink">
                                <span
                                  className={`mr-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    mov.type === "sale"
                                      ? "bg-[#E8F5E9] text-success-ink"
                                      : mov.type === "supply"
                                      ? "bg-[#F3E8CE] text-accent-ink"
                                      : "bg-[#FEE2E2] text-danger"
                                  }`}
                                >
                                  {MOVEMENT_TYPE_LABEL[mov.type]}
                                </span>
                                {mov.description}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted">
                                {new Date(mov.created_at).toLocaleTimeString(
                                  "pt-BR",
                                  {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    timeZone: "America/Sao_Paulo",
                                  }
                                )}{" "}
                                · {PAYMENT_LABEL[mov.payment_method]} ·{" "}
                                {mov.created_by_name}
                              </p>
                            </div>

                            <span
                              className={`whitespace-nowrap font-mono text-sm font-bold ${
                                isOut ? "text-danger" : "text-success-ink"
                              }`}
                            >
                              {isOut ? "− " : "+ "}
                              {formatBRL(mov.amount)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Breakdown by Payment */}
                <div className="rounded-2xl border border-border bg-surface p-4 lg:self-start">
                  <h2 className="font-display text-xl font-bold text-ink">
                    Resumo por Pagamento
                  </h2>
                  <div className="mt-3 space-y-1.5 text-xs">
                    {(
                      ["dinheiro", "pix", "credito", "debito", "outros"] as const
                    ).map((method) => (
                      <div
                        key={method}
                        className="flex items-center justify-between rounded-xl bg-bg px-3 py-2"
                      >
                        <span className="font-medium text-muted">
                          {PAYMENT_LABEL[method]}
                        </span>
                        <span className="font-mono font-bold text-ink">
                          {formatBRL(
                            openRegister.summary.by_payment_method[method]
                          )}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between rounded-xl bg-ink px-3 py-2.5 text-sm font-bold text-[#F3E8CE]">
                      <span>Total Geral</span>
                      <span className="font-mono">
                        {formatBRL(openRegister.summary.expected_total_balance)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )
        ) : (
          /* History Tab */
          <div className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="font-display text-2xl font-bold text-ink">
              Histórico Recente de Caixas
            </h2>
            {recentRegisters.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted">
                Nenhum histórico registrado ainda.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-muted">
                      <th className="py-2 pr-3">Código</th>
                      <th className="py-2 pr-3">Operador</th>
                      <th className="py-2 pr-3">Abertura</th>
                      <th className="py-2 pr-3">Inicial</th>
                      <th className="py-2 pr-3">Esperado</th>
                      <th className="py-2 pr-3">Conferido</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {recentRegisters.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 pr-3 font-mono font-bold text-primary">
                          #{r.code}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-ink">
                          {r.opened_by_name}
                        </td>
                        <td className="py-2.5 pr-3 text-muted">
                          {new Date(r.opened_at).toLocaleString("pt-BR", {
                            timeZone: "America/Sao_Paulo",
                          })}
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {formatBRL(r.opening_balance)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {r.expected_balance !== null
                            ? formatBRL(r.expected_balance)
                            : "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-bold">
                          {r.reported_balance !== null
                            ? formatBRL(r.reported_balance)
                            : "—"}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              r.status === "open"
                                ? "bg-[#E8F5E9] text-success-ink"
                                : "bg-bg text-muted"
                            }`}
                          >
                            {r.status === "open" ? "Aberto" : "Fechado"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Movement Modal */}
      {movementModalType && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setMovementModalType(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="cash-mov-modal-title"
            onSubmit={handleCreateMovement}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="cash-mov-modal-title"
                className="font-display text-2xl font-bold text-ink"
              >
                Registrar {MOVEMENT_TYPE_LABEL[movementModalType]}
              </h2>
              <button
                type="button"
                onClick={() => setMovementModalType(null)}
                aria-label="Fechar modal de lançamento"
                className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="cash-mov-amount"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Valor (R$)
                </label>
                <input
                  id="cash-mov-amount"
                  type="text"
                  required
                  value={movAmount}
                  onChange={(e) => setMovAmount(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 font-mono text-sm font-bold outline-none focus:border-primary"
                />
              </div>
              <div>
                <label
                  htmlFor="cash-mov-method"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Forma de Pagamento
                </label>
                <select
                  id="cash-mov-method"
                  value={movMethod}
                  onChange={(e) =>
                    setMovMethod(e.target.value as CashPaymentMethod)
                  }
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-xs font-medium outline-none focus:border-primary"
                >
                  <option value="dinheiro">Dinheiro</option>
                  <option value="pix">Pix</option>
                  <option value="credito">Cartão de Crédito</option>
                  <option value="debito">Cartão de Débito</option>
                  <option value="outros">Outros</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="cash-mov-desc"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Descrição
                </label>
                <input
                  id="cash-mov-desc"
                  type="text"
                  required
                  value={movDescription}
                  onChange={(e) => setMovDescription(e.target.value)}
                  placeholder="Ex: Compra de morangos / Troco adicional"
                  className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-xs outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovementModalType(null)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="cursor-pointer rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white hover:bg-brand-deep disabled:opacity-50"
              >
                {busy ? "Salvando..." : "Salvar Lançamento"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Close Register Modal */}
      {closeModalOpen && openRegister && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCloseModalOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="cash-close-modal-title"
            onSubmit={handleCloseRegister}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="cash-close-modal-title"
                className="font-display text-2xl font-bold text-ink"
              >
                Fechar Caixa #{openRegister.code}
              </h2>
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                aria-label="Fechar modal de fechamento"
                className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">
              Confira o valor em dinheiro na gaveta antes de encerrar o turno.
            </p>

            <div className="mt-4 space-y-2.5 rounded-xl bg-bg p-3.5 text-xs">
              <div className="flex justify-between">
                <span>Esperado em Dinheiro (Sistema):</span>
                <span className="font-mono font-bold text-brand-deep">
                  {formatBRL(openRegister.summary.expected_cash_balance)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Total Geral do Turno (Todas Formas):</span>
                <span className="font-mono font-bold text-ink">
                  {formatBRL(openRegister.summary.expected_total_balance)}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="cash-reported-balance"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Valor Conferido em Dinheiro (R$)
              </label>
              <input
                id="cash-reported-balance"
                type="text"
                required
                value={reportedBalanceInput}
                onChange={(e) => setReportedBalanceInput(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 font-mono text-base font-bold outline-none focus:border-primary"
              />
              <p
                className={`mt-1.5 font-mono text-xs font-semibold ${
                  closeDiff === 0
                    ? "text-success-ink"
                    : closeDiff > 0
                    ? "text-accent-ink"
                    : "text-danger"
                }`}
              >
                Diferença: {closeDiff > 0 ? "+" : ""}
                {formatBRL(closeDiff)}
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="cursor-pointer rounded-xl bg-ink px-5 py-2 text-xs font-bold text-[#F3E8CE] hover:bg-brand-deep disabled:opacity-50"
              >
                {busy ? "Fechando..." : "Confirmar Fechamento & Imprimir"}
              </button>
            </div>
          </form>
        </div>
      )}

      {printRegister && (
        <CashRegisterReceiptModal
          register={printRegister}
          store={store}
          onClose={() => setPrintRegister(null)}
        />
      )}
    </>
  );
}
