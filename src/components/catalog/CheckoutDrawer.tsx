"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarHeart,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import {
  DeliveryAddressForm,
  type DeliveryFormState,
} from "./DeliveryAddressForm";
import type { CartItem } from "@/lib/cart/use-cart";
import { formatBRL } from "@/lib/utils";
import type {
  DeliveryNeighborhood,
  FreightQuote,
  Order,
  PaymentMethod,
  StoreSettings,
} from "@/types/database";

interface CheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  store: StoreSettings;
  isStoreOpen: boolean;
  neighborhoods: DeliveryNeighborhood[];
  items: CartItem[];
  subtotal: number;
  onUpdateQuantity: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
}

export function CheckoutDrawer({
  open,
  onClose,
  store,
  isStoreOpen,
  neighborhoods,
  items,
  subtotal,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}: CheckoutDrawerProps) {
  const router = useRouter();
  const [fulfillment, setFulfillment] = useState<
    "delivery" | "pickup" | "dine_in"
  >("delivery");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentMethod, "combinado">>("pix");
  const [changeFor, setChangeFor] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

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

  if (!open) return null;

  const deliveryFee = fulfillment === "delivery" ? quote?.fee ?? 0 : 0;
  const total = Number((subtotal + deliveryFee).toFixed(2));
  const belowMinOrder =
    fulfillment === "delivery" && subtotal < store.min_order_value;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError("Sua sacola está vazia.");
      return;
    }
    if (belowMinOrder) {
      setError(
        `O pedido mínimo para delivery é de ${formatBRL(store.min_order_value)}.`
      );
      return;
    }
    if (fulfillment === "delivery" && !quote) {
      setError("Calcule o frete informando seu CEP ou selecionando o bairro.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fulfillment_type: fulfillment,
          customer_name: customerName,
          customer_phone: customerPhone,
          payment_method: paymentMethod,
          change_for:
            paymentMethod === "dinheiro" && changeFor
              ? Number(changeFor)
              : null,
          notes: orderNotes,
          delivery:
            fulfillment === "delivery"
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
          items: items.map((it) => ({
            product_id: it.product_id,
            quantity: it.quantity,
            addon_item_ids: it.addons.map((a) => a.id),
            notes: it.notes,
          })),
        }),
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        setError(data.error ?? "Não foi possível enviar o pedido.");
        return;
      }

      onClearCart();
      onClose();
      router.push(`/pedido/${data.order.public_code}`);
    } catch {
      setError("Falha de conexão ao enviar pedido.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-primary" />
            <h2 className="font-display text-2xl font-bold text-brand-deep">
              Sua Sacola
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-border p-1.5 text-muted hover:text-ink"
            aria-label="Fechar sacola"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!isStoreOpen && (
            <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs">
              <p className="font-semibold text-ink">
                Loja fechada para entrega imediata no momento
              </p>
              <p className="mt-1 text-muted">
                Quer garantir sua sobremesa para uma data especial? Nossas{" "}
                <Link
                  href="/encomendas"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 font-semibold text-primary underline"
                >
                  <CalendarHeart className="h-3.5 w-3.5" />
                  Encomendas de Natal
                </Link>{" "}
                funcionam 24h por dia.
              </p>
            </div>
          )}

          {items.length === 0 ? (
            <div className="py-12 text-center">
              <p className="font-display text-2xl font-semibold text-brand-deep">
                Sua sacola está vazia
              </p>
              <p className="mt-1 text-xs text-muted">
                Escolha seus pudins e doces no cardápio para montar o pedido.
              </p>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmit} className="space-y-5">
              {/* Items List */}
              <div className="space-y-2.5">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border bg-bg/40 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">
                        {item.name}
                      </p>
                      {item.addons.length > 0 && (
                        <p className="mt-0.5 text-[11px] text-muted">
                          + {item.addons.map((a) => a.name).join(", ")}
                        </p>
                      )}
                      {item.notes && (
                        <p className="mt-0.5 text-[11px] italic text-muted">
                          Obs.: {item.notes}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-xs font-semibold text-brand-deep">
                        {formatBRL(item.unit_price * item.quantity)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.key, -1)}
                        className="cursor-pointer rounded-lg border border-border bg-surface p-1 text-ink hover:border-primary"
                        aria-label="Diminuir"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.key, 1)}
                        className="cursor-pointer rounded-lg border border-border bg-surface p-1 text-ink hover:border-primary"
                        aria-label="Aumentar"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.key)}
                        className="cursor-pointer rounded-lg p-1 text-muted hover:text-danger"
                        aria-label="Remover item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Fulfillment Mode */}
              <div>
                <p className="mb-2 text-xs font-semibold text-ink">
                  Como deseja receber?
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "delivery", label: "Delivery" },
                      { id: "pickup", label: "Retirada" },
                      { id: "dine_in", label: "Na loja" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFulfillment(opt.id)}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        fulfillment === opt.id
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-bg/50 text-ink hover:border-primary"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {fulfillment === "delivery" && (
                <DeliveryAddressForm
                  value={delivery}
                  onChange={setDelivery}
                  neighborhoods={neighborhoods}
                  quote={quote}
                  onQuoteChange={setQuote}
                />
              )}

              {/* Customer Info */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink">
                    Seu nome *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nome completo"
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

              {/* Payment */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">
                  Forma de pagamento
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "pix", label: "Pix (copia e cola)" },
                      { id: "dinheiro", label: "Dinheiro" },
                      { id: "credito", label: "Cartão de Crédito" },
                      { id: "debito", label: "Cartão de Débito" },
                    ] as const
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        paymentMethod === pm.id
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-bg/50 text-ink hover:border-primary"
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === "dinheiro" && (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={changeFor}
                    onChange={(e) => setChangeFor(e.target.value)}
                    placeholder="Troco para quanto? (ex.: 100)"
                    className="w-full rounded-xl border border-border bg-bg/40 px-3 py-2 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Observações gerais do pedido
                </label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Ex.: Mandar colher descartável, caprichar na calda..."
                  className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>

              {belowMinOrder && (
                <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-warning">
                  Pedido mínimo para delivery:{" "}
                  <strong>{formatBRL(store.min_order_value)}</strong>. Faltam{" "}
                  {formatBRL(store.min_order_value - subtotal)}.
                </p>
              )}

              {error && (
                <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer Totals & Submit */}
        {items.length > 0 && (
          <div className="border-t border-border bg-bg/70 px-5 py-4">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span className="font-mono text-ink">{formatBRL(subtotal)}</span>
              </div>
              {fulfillment === "delivery" && (
                <div className="flex justify-between text-muted">
                  <span>Taxa de entrega</span>
                  <span className="font-mono text-ink">
                    {quote ? formatBRL(quote.fee) : "A calcular"}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-bold text-brand-deep">
                <span>Total</span>
                <span className="font-mono text-base">{formatBRL(total)}</span>
              </div>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || belowMinOrder}
              className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Finalizar Pedido · {formatBRL(total)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
