"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  CalendarHeart,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
} from "lucide-react";
import {
  DeliveryAddressForm,
  type DeliveryFormState,
} from "./DeliveryAddressForm";
import { useCart } from "@/lib/cart/use-cart";
import { formatBRL } from "@/lib/utils";
import type {
  DeliveryNeighborhood,
  FreightQuote,
  Order,
  PaymentMethod,
  Product,
  SchedulingCampaign,
  StoreSettings,
} from "@/types/database";

interface ChristmasSchedulerProps {
  store: StoreSettings;
  campaign: SchedulingCampaign | null;
  products: Product[];
  neighborhoods: DeliveryNeighborhood[];
  dateUsage: Record<string, number>;
}

function buildDateRange(start: string, end: string): string[] {
  const dates: string[] = [];
  const cur = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  while (cur <= last && dates.length < 45) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

function formatDatePtBr(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
}

export function ChristmasScheduler({
  store,
  campaign,
  products,
  neighborhoods,
  dateUsage,
}: ChristmasSchedulerProps) {
  const router = useRouter();
  const cart = useCart("scheduled");

  const availableDates = useMemo(() => {
    if (!campaign) return [];
    return buildDateRange(campaign.start_date, campaign.end_date);
  }, [campaign]);

  const [selectedDate, setSelectedDate] = useState<string>(
    availableDates[0] ?? ""
  );
  const [selectedSlot, setSelectedSlot] = useState<string>(
    campaign?.available_slots_json[0] ?? ""
  );
  const [deliveryMode, setDeliveryMode] = useState<"pickup" | "delivery">(
    "pickup"
  );
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentMethod, "combinado">>("pix");
  const [notes, setNotes] = useState("");

  const [delivery, setDelivery] = useState<DeliveryFormState>({
    cep: "",
    street: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "Volta Redonda",
    reference: "",
    neighborhoodId: "",
  });
  const [quote, setQuote] = useState<FreightQuote | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!campaign) {
    return (
      <div className="min-h-screen bg-bg px-4 py-12 text-ink">
        <div className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-8 text-center">
          <CalendarHeart className="mx-auto h-10 w-10 text-primary" />
          <h1 className="mt-4 font-display text-3xl font-bold text-brand-deep">
            Nenhuma campanha de encomendas ativa
          </h1>
          <p className="mt-2 text-sm text-muted">
            No momento estamos atendendo apenas pelo cardápio do dia ou pelo WhatsApp.
          </p>
          <Link
            href="/cardapio"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-deep"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir para o Cardápio
          </Link>
        </div>
      </div>
    );
  }

  const deliveryFee = deliveryMode === "delivery" ? quote?.fee ?? 0 : 0;
  const total = Number((cart.subtotal + deliveryFee).toFixed(2));
  const depositValue = Number(
    ((total * campaign.deposit_percent) / 100).toFixed(2)
  );

  function getQtyForProduct(productId: string): number {
    return cart.items
      .filter((i) => i.product_id === productId)
      .reduce((s, i) => s + i.quantity, 0);
  }

  function adjustProductQty(product: Product, delta: number) {
    const existing = cart.items.find((i) => i.product_id === product.id);
    if (existing) {
      cart.updateQuantity(existing.key, delta);
    } else if (delta > 0) {
      cart.addItem(product, delta, [], "");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!campaign) return;
    setError(null);

    if (cart.items.length === 0) {
      setError("Escolha pelo menos um item para sua encomenda.");
      return;
    }
    if (!selectedDate || !selectedSlot) {
      setError("Escolha a data e o turno de entrega/retirada.");
      return;
    }
    if (deliveryMode === "delivery" && !quote) {
      setError("Calcule o frete informando CEP ou selecionando seu bairro.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fulfillment_type: "scheduled",
          scheduled_delivery_mode: deliveryMode,
          campaign_id: campaign.id,
          scheduled_date: selectedDate,
          scheduled_slot: selectedSlot,
          customer_name: customerName,
          customer_phone: customerPhone,
          payment_method: paymentMethod,
          notes,
          delivery:
            deliveryMode === "delivery"
              ? {
                  cep: delivery.cep,
                  street: delivery.street,
                  number: delivery.number,
                  complement: delivery.complement,
                  neighborhood: delivery.neighborhood,
                  city: delivery.city,
                  reference: delivery.reference,
                  neighborhoodId: delivery.neighborhoodId || undefined,
                }
              : undefined,
          items: cart.items.map((it) => ({
            product_id: it.product_id,
            quantity: it.quantity,
            notes: it.notes,
          })),
        }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? "Não foi possível enviar a encomenda.");
        return;
      }
      cart.clearCart();
      router.push(`/pedido/${data.order.public_code}`);
    } catch {
      setError("Falha de conexão ao enviar encomenda.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg pb-16 text-ink">
      {/* Header */}
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-white p-0.5 shadow-2xs">
              <Image
                src="/brand/logo-selo-circular-transparente.png"
                alt="Família do Pudim"
                width={40}
                height={40}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="font-display text-xl font-bold leading-none text-brand-deep sm:text-2xl">
                {campaign.name}
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-accent-ink">
                {store.store_name} · Encomendas 24h com Autorização
              </p>
            </div>
          </div>

          <Link
            href="/cardapio"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3.5 py-1.5 text-xs font-semibold text-primary hover:border-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Cardápio do dia
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-8 lg:grid-cols-[1.2fr_0.9fr] sm:px-6">
        {/* Left: Products Eligible for Scheduling */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-accent/40 bg-brand-deep p-5 text-[#F9F2EA]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F2D17B]">
              <Clock className="h-4 w-4" />
              Agendamento aberto 24 horas por dia
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Monte sua encomenda especial
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#E6D9CB] sm:text-sm">
              Escolha os itens abaixo, selecione a data e o turno. Seu pedido entra para análise da loja e, após autorizado, enviamos a confirmação e os dados do sinal ({campaign.deposit_percent}%) via Pix.
            </p>
          </div>

          <div className="space-y-3">
            {products.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                Nenhum item habilitado para agendamento no momento.
              </div>
            ) : (
              products.map((product) => {
                const qty = getQtyForProduct(product.id);
                return (
                  <div
                    key={product.id}
                    className={`flex items-center justify-between gap-4 rounded-2xl border bg-surface p-4 transition-colors ${
                      qty > 0 ? "border-primary" : "border-border"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-border bg-bg">
                        {product.image_url ? (
                          <Image
                            src={product.image_url}
                            alt={product.name}
                            fill
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center p-2">
                            <Image
                              src="/brand/logo-selo-circular-transparente.png"
                              alt=""
                              width={40}
                              height={40}
                              className="h-9 w-9 object-contain opacity-65"
                            />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-ink sm:text-base">
                          {product.name}
                        </h2>
                        {product.description && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                            {product.description}
                          </p>
                        )}
                        <p className="mt-1 font-mono text-sm font-bold text-brand-deep">
                          {formatBRL(product.sale_price)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-xl border border-border bg-bg/50 px-2 py-1">
                      <button
                        type="button"
                        disabled={qty === 0}
                        onClick={() => adjustProductQty(product, -1)}
                        className="cursor-pointer rounded-lg p-1 text-ink hover:bg-surface disabled:opacity-35"
                        aria-label={`Remover ${product.name}`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-6 text-center font-mono text-sm font-bold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustProductQty(product, 1)}
                        className="cursor-pointer rounded-lg p-1 text-ink hover:bg-surface"
                        aria-label={`Adicionar ${product.name}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Date, Slot, Delivery & Submit */}
        <section>
          <form
            onSubmit={handleSubmit}
            className="sticky top-6 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-xs"
          >
            <h2 className="font-display text-2xl font-bold text-brand-deep">
              Data, Turno & Seus Dados
            </h2>

            {/* Date Picker Grid */}
            <div>
              <label className="block text-xs font-semibold text-ink">
                1. Escolha a data ({campaign.start_date.slice(5)} até{" "}
                {campaign.end_date.slice(5)})
              </label>
              <select
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-bg/40 px-3 py-2.5 text-sm font-medium text-ink focus:border-primary focus:bg-surface focus:outline-none"
              >
                {availableDates.map((d) => {
                  const used = dateUsage[d] ?? 0;
                  const max = campaign.max_orders_per_day;
                  const full = Boolean(max && used >= max);
                  const remaining = max ? Math.max(0, max - used) : null;
                  return (
                    <option key={d} value={d} disabled={full}>
                      {formatDatePtBr(d)} ({d})
                      {remaining !== null
                        ? full
                          ? " — ESGOTADO"
                          : ` — ${remaining} vagas`
                        : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Slot Picker */}
            <div>
              <label className="block text-xs font-semibold text-ink">
                2. Turno de retirada ou entrega
              </label>
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {campaign.available_slots_json.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      selectedSlot === slot
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-bg/40 text-ink hover:border-primary"
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            {/* Pickup or Delivery */}
            <div>
              <label className="block text-xs font-semibold text-ink">
                3. Retirada ou Entrega
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryMode("pickup")}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold ${
                    deliveryMode === "pickup"
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-bg/40 text-ink"
                  }`}
                >
                  Retirar na loja (Monte Castelo)
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode("delivery")}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold ${
                    deliveryMode === "delivery"
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-bg/40 text-ink"
                  }`}
                >
                  Receber por Delivery
                </button>
              </div>
            </div>

            {deliveryMode === "delivery" && (
              <DeliveryAddressForm
                value={delivery}
                onChange={setDelivery}
                neighborhoods={neighborhoods}
                quote={quote}
                onQuoteChange={setQuote}
              />
            )}

            {/* Customer */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Seu nome"
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink">
                  WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="(24) 99999-9999"
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Preferência de pagamento
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as Exclude<PaymentMethod, "combinado">
                  )
                }
                className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
              >
                <option value="pix">Pix (após autorização da loja)</option>
                <option value="credito">Cartão de Crédito</option>
                <option value="debito">Cartão de Débito</option>
                <option value="dinheiro">Dinheiro</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Observações (ex.: embalagem presente, recado)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            {/* Summary */}
            <div className="space-y-1.5 rounded-xl border border-border bg-bg/60 p-3.5 text-xs">
              <div className="flex justify-between text-muted">
                <span>Itens selecionados ({cart.totalCount})</span>
                <span className="font-mono text-ink">
                  {formatBRL(cart.subtotal)}
                </span>
              </div>
              {deliveryMode === "delivery" && (
                <div className="flex justify-between text-muted">
                  <span>Frete estimado</span>
                  <span className="font-mono text-ink">
                    {quote ? formatBRL(quote.fee) : "A calcular"}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-brand-deep">
                <span>Total da encomenda</span>
                <span className="font-mono">{formatBRL(total)}</span>
              </div>
              {campaign.deposit_percent > 0 && total > 0 && (
                <p className="pt-1 text-[11px] text-primary">
                  Sinal ({campaign.deposit_percent}% após autorização):{" "}
                  <strong className="font-mono">{formatBRL(depositValue)}</strong>
                </p>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-border bg-bg/40 px-3 py-2.5 text-[11px] text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                O agendamento só é confirmado após autorização da{" "}
                <strong className="text-ink">{store.store_name}</strong>.
              </span>
            </div>

            {error && (
              <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || cart.items.length === 0}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Enviar Encomenda para Autorização
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
