"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  CalendarHeart,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { formatBRL } from "@/lib/utils";
import type { Order, OrderStatus, SchedulingCampaign } from "@/types/database";

interface PublicStoreBrief {
  store_name: string;
  address: string;
  phone: string;
  whatsapp: string;
  pix_key: string;
  pix_receiver_name: string;
}

interface OrderTrackerProps {
  initialOrder: Order;
  store: PublicStoreBrief;
  campaign: SchedulingCampaign | null;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  aguardando_autorizacao: "Aguardando Autorização da Loja",
  autorizado: "Encomenda Autorizada",
  recusado: "Encomenda Não Autorizada",
  iniciado: "Pedido Recebido",
  preparando: "Em Preparo",
  pronto: "Pronto",
  em_rota: "Saiu para Entrega",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

export function OrderTracker({
  initialOrder,
  store,
  campaign,
}: OrderTrackerProps) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [copiedPix, setCopiedPix] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const prevStatusRef = useRef<OrderStatus>(initialOrder.status);
  const lastFetchAtMsRef = useRef<number>(0);

  const isScheduled = order.fulfillment_type === "scheduled";
  const isRejectedOrCanceled =
    order.status === "recusado" || order.status === "cancelado";
  const isTerminalStatus =
    order.status === "finalizado" || isRejectedOrCanceled;

  const steps: { key: OrderStatus; label: string }[] = isScheduled
    ? [
        { key: "aguardando_autorizacao", label: "Aguardando Autorização" },
        { key: "autorizado", label: "Autorizado pela Loja" },
        { key: "preparando", label: "Em Preparo" },
        { key: "pronto", label: "Pronto" },
        { key: "finalizado", label: "Finalizado" },
      ]
    : order.fulfillment_type === "delivery"
      ? [
          { key: "iniciado", label: "Pedido Recebido" },
          { key: "preparando", label: "Preparando" },
          { key: "pronto", label: "Pronto" },
          { key: "em_rota", label: "Em Rota" },
          { key: "finalizado", label: "Finalizado" },
        ]
      : [
          { key: "iniciado", label: "Pedido Recebido" },
          { key: "preparando", label: "Preparando" },
          { key: "pronto", label: "Pronto para Retirada" },
          { key: "finalizado", label: "Finalizado" },
        ];

  const currentStepIdx = steps.findIndex((s) => s.key === order.status);

  const depositPercent = campaign?.deposit_percent ?? 50;
  const pixDueAmount = isScheduled
    ? Number(((order.total * depositPercent) / 100).toFixed(2))
    : order.total;

  const fetchLatestOrder = useCallback(
    async (silent: boolean) => {
      const nowMs = Date.now();
      if (silent && nowMs - lastFetchAtMsRef.current < 3000) {
        return;
      }
      lastFetchAtMsRef.current = nowMs;

      if (!silent) setRefreshing(true);
      try {
        const res = await fetch(
          `/api/orders/public/${encodeURIComponent(order.public_code)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = (await res.json()) as { order?: Order };
          if (data.order) {
            if (data.order.status !== prevStatusRef.current) {
              prevStatusRef.current = data.order.status;
              setStatusNotice(
                `Status atualizado: ${STATUS_LABELS[data.order.status]}`
              );
            }
            setOrder(data.order);
            setLastCheckedAt(
              new Date().toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })
            );
          }
        }
      } catch {
        // Ignore transient network errors on background refresh
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [order.public_code]
  );

  useEffect(() => {
    setLastCheckedAt(
      new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    );
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = setTimeout(() => setStatusNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [statusNotice]);

  useEffect(() => {
    if (isTerminalStatus) return;

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLatestOrder(true);
      }
    }, 10000);

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        void fetchLatestOrder(true);
      }
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, [isTerminalStatus, fetchLatestOrder]);

  function handleRefresh() {
    void fetchLatestOrder(false);
  }

  async function handleCopyPix() {
    try {
      await navigator.clipboard.writeText(store.pix_key);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 3000);
    } catch {
      // Ignore clipboard permission denial
    }
  }

  const whatsappSummaryText = [
    `Olá ${store.store_name}! Acabei de enviar ${
      isScheduled ? "minha encomenda" : "meu pedido"
    } *${order.public_code}*:`,
    `Cliente: ${order.customer_name}`,
    isScheduled && order.scheduled_for
      ? `Data/Turno: ${order.scheduled_for.slice(0, 10)} (${
          order.scheduled_slot ?? ""
        })`
      : null,
    ...order.items.map(
      (it) => `- ${it.quantity}x ${it.product_name} (${formatBRL(it.total_price)})`
    ),
    order.delivery_fee > 0
      ? `Entrega: ${formatBRL(order.delivery_fee)}`
      : null,
    `Total: *${formatBRL(order.total)}*`,
  ]
    .filter(Boolean)
    .join("\n");

  const whatsappUrl = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(
    whatsappSummaryText
  )}`;

  return (
    <div className="min-h-screen bg-bg px-4 py-8 text-ink sm:px-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/cardapio"
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao cardápio
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {isTerminalStatus ? (
              <span className="inline-flex items-center rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-semibold text-muted">
                Pedido encerrado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-[#E8F5E9] px-3 py-1 text-[11px] font-semibold text-success-ink">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
                Ao vivo · atualiza a cada 10s
                {lastCheckedAt ? ` (${lastCheckedAt})` : ""}
              </span>
            )}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-primary"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Atualizar agora
            </button>
          </div>
        </div>

        {statusNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-success/40 bg-[#E8F5E9] px-4 py-2.5 text-xs font-semibold text-success-ink shadow-xs"
          >
            {statusNotice}
          </div>
        )}

        {/* Status Card */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <Image
                src="/brand/logo-selo-circular-transparente.png"
                alt="Família do Pudim"
                width={44}
                height={44}
                className="h-11 w-11 object-contain"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-primary">
                    {order.public_code}
                  </span>
                  {isScheduled && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#7A5D12]">
                      <CalendarHeart className="h-3 w-3" />
                      Encomenda Agendada
                    </span>
                  )}
                </div>
                <h1 className="mt-1 font-display text-2xl font-bold text-brand-deep">
                  {STATUS_LABELS[order.status]}
                </h1>
              </div>
            </div>

            <span className="font-mono text-xs text-muted">
              Pedido #{order.order_number}
            </span>
          </div>

          {/* Timeline */}
          {isRejectedOrCanceled ? (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-xs text-danger">
              <XCircle className="h-5 w-5 shrink-0" />
              <p>
                Este pedido foi{" "}
                <strong>
                  {order.status === "recusado" ? "não autorizado" : "cancelado"}
                </strong>
                . Fale conosco pelo WhatsApp para mais detalhes.
              </p>
            </div>
          ) : (
            <ol className="mt-5 grid gap-2.5 sm:grid-cols-5">
              {steps.map((step, idx) => {
                const done = currentStepIdx >= idx;
                const current = currentStepIdx === idx;
                return (
                  <li
                    key={step.key}
                    className={`rounded-xl border p-2.5 text-center text-[11px] font-semibold ${
                      current
                        ? "border-primary bg-primary text-white"
                        : done
                          ? "border-success/40 bg-success/10 text-success"
                          : "border-border bg-bg/50 text-muted"
                    }`}
                  >
                    <div className="mx-auto mb-1 flex h-5 w-5 items-center justify-center">
                      {done ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Clock className="h-4 w-4 opacity-50" />
                      )}
                    </div>
                    {step.label}
                  </li>
                );
              })}
            </ol>
          )}

          {isScheduled && order.status === "aguardando_autorizacao" && (
            <p className="mt-4 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-ink">
              Sua encomenda para{" "}
              <strong>{order.scheduled_for?.slice(0, 10)}</strong> (
              <strong>{order.scheduled_slot}</strong>) está aguardando a
              confirmação da loja. Envie o resumo no WhatsApp abaixo para agilizar.
            </p>
          )}
        </div>

        {/* Pix Copia e Cola */}
        {order.payment_method === "pix" && !isRejectedOrCanceled && (
          <div className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-muted">
                  {isScheduled
                    ? `Chave Pix para o sinal (${depositPercent}% após autorização)`
                    : "Chave Pix da loja (pagamento na entrega ou antecipado)"}
                </p>
                <p className="mt-1 font-mono text-base font-bold text-brand-deep">
                  {store.pix_key}
                </p>
                <p className="text-xs text-muted">
                  Favorecido: {store.pix_receiver_name} · Valor:{" "}
                  <strong className="font-mono text-ink">
                    {formatBRL(pixDueAmount)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyPix}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep"
              >
                {copiedPix ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copiedPix ? "Chave copiada!" : "Copiar chave Pix"}
              </button>
            </div>
          </div>
        )}

        {/* Order Summary */}
        <div className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="font-display text-xl font-bold text-brand-deep">
            Resumo dos Itens
          </h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {order.items.map((it) => (
              <li
                key={it.id}
                className="flex items-start justify-between gap-4 py-2.5"
              >
                <div>
                  <p className="font-semibold text-ink">
                    {it.quantity}x {it.product_name}
                  </p>
                  {it.addons_json.length > 0 && (
                    <p className="text-xs text-muted">
                      + {it.addons_json.map((a) => a.item_name).join(", ")}
                    </p>
                  )}
                  {it.notes && (
                    <p className="text-xs italic text-muted">Obs.: {it.notes}</p>
                  )}
                </div>
                <span className="font-mono text-sm font-semibold text-brand-deep">
                  {formatBRL(it.total_price)}
                </span>
              </li>
            ))}
          </ul>

          {order.delivery_address_json && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-bg/50 p-3 text-xs text-muted">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-semibold text-ink">
                  {order.delivery_address_json.street},{" "}
                  {order.delivery_address_json.number}
                  {order.delivery_address_json.complement
                    ? ` — ${order.delivery_address_json.complement}`
                    : ""}
                </p>
                <p>
                  {order.delivery_address_json.neighborhood},{" "}
                  {order.delivery_address_json.city}
                </p>
              </div>
            </div>
          )}

          <div className="mt-4 space-y-1 border-t border-border pt-3 text-xs">
            <div className="flex justify-between text-muted">
              <span>Subtotal</span>
              <span className="font-mono text-ink">
                {formatBRL(order.subtotal)}
              </span>
            </div>
            {order.delivery_fee > 0 && (
              <div className="flex justify-between text-muted">
                <span>Entrega</span>
                <span className="font-mono text-ink">
                  {formatBRL(order.delivery_fee)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-base font-bold text-brand-deep">
              <span>Total</span>
              <span className="font-mono">{formatBRL(order.total)}</span>
            </div>
          </div>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-success px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" />
            Enviar resumo no WhatsApp da loja
          </a>
        </div>
      </div>
    </div>
  );
}
