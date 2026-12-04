"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  CalendarHeart,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Printer,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { OrderReceiptModal } from "@/components/admin/Receipt80mm";
import { PushNotificationControl } from "@/components/admin/PushNotificationControl";
import { createClient } from "@/lib/supabase/client";
import { formatBRL } from "@/lib/utils";
import type {
  AuthorizeOrderResult,
  Order,
  OrderOrigin,
  OrderStatus,
  StoreSettings,
} from "@/types/database";

interface OrdersBoardProps {
  initialOrders: Order[];
  store: StoreSettings;
  supabaseEnabled: boolean;
}

type TabKey = "pending_auth" | "active" | "finished" | "all";

const STATUS_LABELS: Record<OrderStatus, string> = {
  aguardando_autorizacao: "Aguardando Autorização",
  autorizado: "Autorizado",
  recusado: "Recusado",
  iniciado: "Iniciado",
  preparando: "Preparando",
  pronto: "Pronto",
  em_rota: "Em Rota",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

const ORIGIN_BADGE: Record<OrderOrigin, string> = {
  pdv: "Balcão PDV",
  catalog: "Catálogo Online",
  whatsapp: "WhatsApp",
  ifood: "iFood",
  "99food": "99Food",
};

const WORKFLOW_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "iniciado", label: "Iniciado" },
  { status: "preparando", label: "Preparando" },
  { status: "pronto", label: "Pronto" },
  { status: "em_rota", label: "Em Rota" },
  { status: "finalizado", label: "Finalizado" },
];

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 gentle chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Ignore autoplay audio restrictions
  }
}

export function OrdersBoard({
  initialOrders,
  store,
  supabaseEnabled,
}: OrdersBoardProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [tab, setTab] = useState<TabKey>(() =>
    initialOrders.some((o) => o.status === "aguardando_autorizacao")
      ? "pending_auth"
      : "active"
  );
  const [originFilter, setOriginFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialOrders[0]?.id ?? null
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [authModal, setAuthModal] = useState<AuthorizeOrderResult | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const knownIdsRef = useRef<Set<string>>(new Set(initialOrders.map((o) => o.id)));

  const fetchOrders = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch("/api/admin/orders?limit=150", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        const nextOrders = (json.orders ?? []) as Order[];
        const hasNew = nextOrders.some((o) => !knownIdsRef.current.has(o.id));
        if (hasNew && knownIdsRef.current.size > 0 && soundEnabled) {
          playNotificationChime();
          setToast("Novo pedido recebido!");
          setTimeout(() => setToast(null), 4500);
        }
        knownIdsRef.current = new Set(nextOrders.map((o) => o.id));
        setOrders(nextOrders);
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [soundEnabled]
  );

  // Supabase Realtime + 20s polling fallback
  useEffect(() => {
    const timer = setInterval(() => {
      void fetchOrders(true);
    }, 20000);

    if (!supabaseEnabled) {
      return () => clearInterval(timer);
    }

    const supabase = createClient();
    const channel = supabase
      .channel("admin-orders-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => {
          void fetchOrders(true);
        }
      )
      .subscribe();

    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabaseEnabled, fetchOrders]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "FAM_PUSH_ORDER") {
        void fetchOrders(true);
      }
    };
    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleSwMessage);
    };
  }, [fetchOrders]);

  const counts = useMemo(() => {
    let pendingAuth = 0;
    let active = 0;
    let finished = 0;
    for (const o of orders) {
      if (o.status === "aguardando_autorizacao") pendingAuth++;
      if (
        ["autorizado", "iniciado", "preparando", "pronto", "em_rota"].includes(
          o.status
        )
      ) {
        active++;
      }
      if (["finalizado", "cancelado", "recusado"].includes(o.status)) {
        finished++;
      }
    }
    return { pendingAuth, active, finished, all: orders.length };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab === "pending_auth" && o.status !== "aguardando_autorizacao") {
        return false;
      }
      if (
        tab === "active" &&
        !["autorizado", "iniciado", "preparando", "pronto", "em_rota"].includes(
          o.status
        )
      ) {
        return false;
      }
      if (
        tab === "finished" &&
        !["finalizado", "cancelado", "recusado"].includes(o.status)
      ) {
        return false;
      }
      if (originFilter !== "all" && o.origin !== originFilter) return false;
      if (q) {
        const hit =
          o.public_code.toLowerCase().includes(q) ||
          String(o.order_number).includes(q) ||
          o.customer_name.toLowerCase().includes(q) ||
          o.customer_phone.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, tab, originFilter, search]);

  const selectedOrder = useMemo(
    () =>
      orders.find((o) => o.id === selectedId) ?? filteredOrders[0] ?? null,
    [orders, selectedId, filteredOrders]
  );

  async function handleStatusChange(orderId: string, status: OrderStatus) {
    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast(json.error ?? "Erro ao atualizar status.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? (json.order as Order) : o))
      );
      setToast(
        status === "finalizado"
          ? "Pedido finalizado e sincronizado com o caixa!"
          : `Status atualizado para ${STATUS_LABELS[status]}.`
      );
      setTimeout(() => setToast(null), 3500);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleAuthorize(
    orderId: string,
    decision: "approved" | "rejected",
    reason?: string
  ) {
    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/authorize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast(json.error ?? "Erro ao processar autorização.");
        return;
      }
      const result = json as AuthorizeOrderResult;
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? result.order : o))
      );
      setRejectTarget(null);
      setRejectReason("");
      setAuthModal(result);
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCopyWaMessage() {
    if (!authModal) return;
    await navigator.clipboard.writeText(authModal.whatsappMessage);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2500);
  }

  function formatWaDirect(order: Order) {
    const digits = order.customer_phone.replace(/\D/g, "");
    const phone = digits.startsWith("55") ? digits : `55${digits}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(
      `Olá ${order.customer_name || ""}! Aqui é da Família do Pudim sobre o pedido ${order.public_code}.`
    )}`;
  }

  return (
    <>
      <div className="no-print space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-ink">
              Pedidos em Tempo Real & Natal 24h
            </h1>
            <p className="text-sm text-[#5C493E]">
              Acompanhe pedidos do catálogo, PDV e autorize encomendas agendadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PushNotificationControl variant="toolbar" />

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                soundEnabled
                  ? "bg-[#E8F5E9] text-success"
                  : "border border-border bg-surface text-muted"
              }`}
            >
              {soundEnabled ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              {supabaseEnabled ? "Realtime · " : "Polling · "}
              Som {soundEnabled ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={() => void fetchOrders(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-bg"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Atualizar
            </button>
          </div>
        </div>

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-accent/40 bg-[#F3E8CE] px-4 py-2.5 text-xs font-semibold text-brand-deep"
          >
            {toast}
          </div>
        )}

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Filtrar pedidos por etapa"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pending_auth"}
            onClick={() => setTab("pending_auth")}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition ${
              tab === "pending_auth"
                ? "border-accent bg-brand-deep text-[#F3E8CE]"
                : "border-accent/50 bg-surface text-brand-deep hover:bg-[#F3E8CE]/40"
            }`}
          >
            ✦ Aguardando Autorização ({counts.pendingAuth})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "active"}
            onClick={() => setTab("active")}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "active"
                ? "border-ink bg-ink text-white"
                : "border-border bg-surface text-muted hover:text-ink"
            }`}
          >
            Em Andamento ({counts.active})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "finished"}
            onClick={() => setTab("finished")}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "finished"
                ? "border-ink bg-ink text-white"
                : "border-border bg-surface text-muted hover:text-ink"
            }`}
          >
            Finalizados ({counts.finished})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "all"}
            onClick={() => setTab("all")}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "all"
                ? "border-ink bg-ink text-white"
                : "border-border bg-surface text-muted hover:text-ink"
            }`}
          >
            Todos ({counts.all})
          </button>
        </div>

        {/* Search & Origin Filter */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-3">
          <div className="relative min-w-[220px] flex-1">
            <label htmlFor="orders-search" className="sr-only">
              Buscar pedido por código, nome ou telefone
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id="orders-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por #FAM, número, nome ou telefone..."
              className="w-full rounded-xl border border-border bg-bg py-2 pr-3 pl-9 text-xs outline-none focus:border-primary"
            />
          </div>
          <div>
            <label htmlFor="orders-origin-filter" className="sr-only">
              Filtrar pedidos por origem
            </label>
            <select
              id="orders-origin-filter"
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value)}
              className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink outline-none focus:border-primary"
            >
            <option value="all">Todas as origens</option>
            <option value="catalog">Catálogo Online</option>
            <option value="pdv">Balcão PDV</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="ifood">iFood</option>
            <option value="99food">99Food</option>
          </select>
          </div>
        </div>

        {/* 2-Column Queue + Detail */}
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
          {/* Queue */}
          <div className="min-w-0 space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
                Nenhum pedido encontrado nesta aba.
              </div>
            ) : (
              filteredOrders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                const isWaitingAuth =
                  order.status === "aguardando_autorizacao";
                return (
                  <div
                    key={order.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(order.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(order.id);
                      }
                    }}
                    className={`cursor-pointer rounded-2xl border bg-surface p-4 transition ${
                      isSelected
                        ? "border-accent ring-2 ring-accent/25"
                        : isWaitingAuth
                        ? "border-accent/60 hover:border-accent"
                        : "border-border hover:border-primary/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-brand-deep">
                          {order.public_code}
                        </span>
                        <span className="rounded-full bg-bg px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                          {ORIGIN_BADGE[order.origin]}
                        </span>
                        {order.fulfillment_type === "scheduled" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8CE] px-2.5 py-0.5 text-[11px] font-bold text-accent-ink">
                            <CalendarHeart className="h-3 w-3" aria-hidden="true" />
                            Encomenda Natal
                          </span>
                        )}
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === "aguardando_autorizacao"
                            ? "bg-[#FEF3C7] text-warning-ink"
                            : order.status === "finalizado" ||
                              order.status === "autorizado"
                            ? "bg-[#E8F5E9] text-success-ink"
                            : order.status === "cancelado" ||
                              order.status === "recusado"
                            ? "bg-[#FEE2E2] text-danger"
                            : "bg-[#F3E8CE] text-primary"
                        }`}
                      >
                        {STATUS_LABELS[order.status]}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {order.customer_name || "Cliente de Balcão"}
                          {order.customer_phone
                            ? ` · ${order.customer_phone}`
                            : ""}
                        </p>
                        <p className="text-xs text-[#5C493E]">
                          {order.items.length}{" "}
                          {order.items.length === 1 ? "item" : "itens"} ·{" "}
                          {order.scheduled_for
                            ? `Agendado: ${order.scheduled_for
                                .slice(0, 10)
                                .split("-")
                                .reverse()
                                .join("/")} (${order.scheduled_slot ?? ""})`
                            : new Date(order.created_at).toLocaleTimeString(
                                "pt-BR",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  timeZone: "America/Sao_Paulo",
                                }
                              )}
                        </p>
                      </div>
                      <p className="font-mono text-base font-bold text-brand-deep">
                        {formatBRL(order.total)}
                      </p>
                    </div>

                    {isWaitingAuth && (
                      <div
                        className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() =>
                            void handleAuthorize(order.id, "approved")
                          }
                          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-success px-3 py-2 text-xs font-bold text-white hover:bg-[#236426] disabled:opacity-50"
                        >
                          {busyOrderId === order.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          Autorizar & Enviar WhatsApp
                        </button>
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => setRejectTarget(order)}
                          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-danger hover:bg-[#FECACA]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Recusar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Right: Order Details */}
          <aside className="rounded-2xl border border-border bg-surface p-5 shadow-xs lg:sticky lg:top-6 lg:self-start">
            {!selectedOrder ? (
              <p className="py-12 text-center text-sm text-muted">
                Selecione um pedido na lista para ver os detalhes.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-accent">
                      {ORIGIN_BADGE[selectedOrder.origin]} ·{" "}
                      {selectedOrder.fulfillment_type === "scheduled"
                        ? "Encomenda Agendada"
                        : selectedOrder.fulfillment_type === "delivery"
                        ? "Delivery"
                        : selectedOrder.fulfillment_type === "pickup"
                        ? "Retirada"
                        : "Balcão / Loja"}
                    </p>
                    <h2 className="font-display text-2xl font-bold text-ink">
                      Pedido {selectedOrder.public_code}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPrintOrder(selectedOrder)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-brand-deep"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir 80mm
                  </button>
                </div>

                {/* Customer + Address */}
                <div className="space-y-1.5 rounded-xl border border-border bg-bg p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      {selectedOrder.customer_name || "Cliente não vinculado"}
                    </span>
                    {selectedOrder.customer_phone && (
                      <a
                        href={formatWaDirect(selectedOrder)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-success hover:underline"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {selectedOrder.customer_phone}
                      </a>
                    )}
                  </div>

                  {selectedOrder.delivery_address_json && (
                    <p className="flex items-start gap-1.5 text-[#5C493E]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>
                        {selectedOrder.delivery_address_json.street},{" "}
                        {selectedOrder.delivery_address_json.number} —{" "}
                        {selectedOrder.delivery_address_json.neighborhood},{" "}
                        {selectedOrder.delivery_address_json.city}
                        {selectedOrder.delivery_address_json.distance_km
                          ? ` (${selectedOrder.delivery_address_json.distance_km.toFixed(1)} km)`
                          : ""}
                      </span>
                    </p>
                  )}

                  {selectedOrder.scheduled_for && (
                    <p className="font-semibold text-brand-deep">
                      Agendamento:{" "}
                      {selectedOrder.scheduled_for
                        .slice(0, 10)
                        .split("-")
                        .reverse()
                        .join("/")}{" "}
                      ({selectedOrder.scheduled_slot})
                    </p>
                  )}
                </div>

                {/* Workflow Stepper */}
                {selectedOrder.status !== "recusado" &&
                  selectedOrder.status !== "cancelado" && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                        Avançar Status do Pedido
                      </p>
                      <div className="grid grid-cols-5 gap-1">
                        {WORKFLOW_STEPS.map((st) => {
                          const isCurrent = selectedOrder.status === st.status;
                          return (
                            <button
                              key={st.status}
                              type="button"
                              disabled={busyOrderId === selectedOrder.id}
                              onClick={() =>
                                void handleStatusChange(
                                  selectedOrder.id,
                                  st.status
                                )
                              }
                              className={`cursor-pointer rounded-lg px-1.5 py-2 text-[10px] font-bold transition ${
                                isCurrent
                                  ? "bg-accent text-white shadow-xs"
                                  : "border border-border bg-bg text-[#5C493E] hover:border-primary"
                              }`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Items */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                    Itens ({selectedOrder.items.length})
                  </p>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-border bg-bg p-3 text-xs">
                    {selectedOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 border-b border-border/60 pb-1.5 last:border-none last:pb-0"
                      >
                        <div>
                          <p className="font-semibold text-ink">
                            {item.quantity}x{" "}
                            {item.pdv_code && (
                              <span className="mr-1 font-mono text-[10px] text-accent">
                                [{item.pdv_code}]
                              </span>
                            )}
                            {item.product_name}
                          </p>
                          {item.addons_json?.length > 0 && (
                            <p className="text-[11px] text-[#5C493E]">
                              +{" "}
                              {item.addons_json
                                .map((a) => a.item_name)
                                .join(", ")}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-[11px] italic text-muted">
                              Obs: {item.notes}
                            </p>
                          )}
                        </div>
                        <span className="font-mono font-bold text-brand-deep">
                          {formatBRL(item.total_price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Totals */}
                <div className="space-y-1 rounded-xl bg-ink p-3.5 text-xs text-[#F9F2EA]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono">
                      {formatBRL(selectedOrder.subtotal)}
                    </span>
                  </div>
                  {selectedOrder.delivery_fee > 0 && (
                    <div className="flex justify-between">
                      <span>Taxa Entrega</span>
                      <span className="font-mono">
                        {formatBRL(selectedOrder.delivery_fee)}
                      </span>
                    </div>
                  )}
                  {selectedOrder.discount > 0 && (
                    <div className="flex justify-between text-[#F3E8CE]">
                      <span>Desconto</span>
                      <span className="font-mono">
                        - {formatBRL(selectedOrder.discount)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-white/15 pt-1.5 text-sm font-bold text-[#F3E8CE]">
                    <span>Total ({selectedOrder.payment_method.toUpperCase()})</span>
                    <span className="font-mono text-base">
                      {formatBRL(selectedOrder.total)}
                    </span>
                  </div>
                </div>

                {selectedOrder.status !== "cancelado" &&
                  selectedOrder.status !== "finalizado" && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleStatusChange(selectedOrder.id, "cancelado")
                      }
                      className="w-full cursor-pointer rounded-xl border border-danger/30 py-2 text-xs font-semibold text-danger hover:bg-[#FEE2E2]"
                    >
                      Cancelar Pedido
                    </button>
                  )}
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Authorization WhatsApp Modal */}
      {authModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setAuthModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="orders-auth-modal-title"
            className="w-full max-w-lg rounded-2xl border border-accent bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-6 w-6 text-success-ink" aria-hidden="true" />
                <h2
                  id="orders-auth-modal-title"
                  className="font-display text-2xl font-bold text-ink"
                >
                  {authModal.order.status === "autorizado"
                    ? "Encomenda Autorizada!"
                    : "Encomenda Recusada"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModal(null)}
                aria-label="Fechar janela de mensagem"
                className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs text-[#5C493E]">
              Mensagem pronta para enviar ao cliente{" "}
              <strong>{authModal.order.customer_name}</strong>:
            </p>
            <div className="mt-3 rounded-xl border border-border bg-bg p-3.5 text-xs leading-relaxed text-ink">
              {authModal.whatsappMessage}
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopyWaMessage()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-xs font-semibold text-ink hover:bg-bg"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
                {copiedWa ? "Copiado!" : "Copiar Mensagem"}
              </button>
              <a
                href={authModal.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-success px-4 py-2 text-xs font-bold text-white hover:bg-[#236426]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir WhatsApp Agora
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setRejectTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="orders-reject-modal-title"
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="orders-reject-modal-title"
              className="font-display text-2xl font-bold text-ink"
            >
              Recusar Encomenda {rejectTarget.public_code}
            </h2>
            <p className="mt-1 text-xs text-muted">
              Informe um motivo opcional para enviarmos na mensagem ao cliente.
            </p>
            <label htmlFor="orders-reject-reason" className="sr-only">
              Motivo da recusa
            </label>
            <textarea
              id="orders-reject-reason"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex: Horário das 14h esgotado para 24/12..."
              className="mt-3 w-full rounded-xl border border-border bg-bg p-3 text-xs outline-none focus:border-primary"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-[#5C493E]"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busyOrderId === rejectTarget.id}
                onClick={() =>
                  void handleAuthorize(
                    rejectTarget.id,
                    "rejected",
                    rejectReason
                  )
                }
                className="cursor-pointer rounded-xl bg-danger px-4 py-2 text-xs font-bold text-white hover:bg-[#9F1D1D]"
              >
                Confirmar Recusa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 80mm Receipt Modal */}
      {printOrder && (
        <OrderReceiptModal
          order={printOrder}
          store={store}
          onClose={() => setPrintOrder(null)}
        />
      )}
    </>
  );
}
