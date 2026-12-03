"use client";

import { useEffect } from "react";
import Image from "next/image";
import { Printer, X } from "lucide-react";
import { formatBRL } from "@/lib/utils";
import type {
  CashRegisterWithDetails,
  Order,
  OrderOrigin,
  PaymentMethod,
  StoreSettings,
} from "@/types/database";

const ORIGIN_LABEL: Record<OrderOrigin, string> = {
  pdv: "Balcão PDV",
  catalog: "Catálogo Online",
  whatsapp: "WhatsApp",
  ifood: "iFood",
  "99food": "99Food",
};

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  dinheiro: "Dinheiro",
  credito: "Cartão de Crédito",
  debito: "Cartão de Débito",
  pix: "Pix",
  combinado: "Combinado",
};

interface OrderReceiptModalProps {
  order: Order;
  store: StoreSettings;
  onClose: () => void;
}

export function OrderReceiptModal({
  order,
  store,
  onClose,
}: OrderReceiptModalProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const createdAt = new Date(order.created_at).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });

  const changeAmount =
    order.payment_method === "dinheiro" &&
    order.change_for &&
    order.change_for > order.total
      ? Number((order.change_for - order.total).toFixed(2))
      : 0;

  return (
    <div
      className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-receipt-modal-title"
        className="print-modal-shell flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-bg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Chrome (hidden when printing) */}
        <div className="no-print flex items-center justify-between border-b border-border bg-surface px-5 py-3.5">
          <div>
            <p
              id="order-receipt-modal-title"
              className="font-display text-xl font-bold text-ink"
            >
              Pré-visualização Cupom 80mm
            </p>
            <p className="font-mono text-xs text-muted">
              {order.public_code} · Pronto para impressora térmica
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-deep"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir 80mm
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-border p-2 text-muted hover:bg-bg hover:text-ink"
              aria-label="Fechar pré-visualização"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable 80mm Thermal Paper */}
        <div className="overflow-y-auto p-5">
          <div className="print-receipt-80mm mx-auto w-[304px] rounded-lg border border-border bg-[#FFFCF7] p-4 font-mono text-[11px] leading-relaxed text-[#1E1410] shadow-sm">
            <div className="flex flex-col items-center text-center">
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-white p-1">
                <Image
                  src="/brand/logo-selo-circular-transparente.png"
                  alt="Família do Pudim"
                  width={40}
                  height={40}
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="text-xs font-bold uppercase tracking-wide">
                {store.legal_name} — CONFEITARIA ARTESANAL
              </p>
              <p className="text-[10px]">
                CNPJ: {store.cnpj} · IE: {store.ie}
              </p>
              <p className="text-[10px]">{store.address}</p>
              <p className="text-[10px]">Tel: {store.phone}</p>
            </div>

            <div className="my-2.5 border-y border-dashed border-[#8E7D71] py-1.5 text-center">
              <p className="font-bold">COMPROVANTE / COMANDA 80MM</p>
              <p className="text-[10px]">
                PEDIDO #{order.order_number} ({order.public_code})
              </p>
              <p className="text-[10px]">
                {createdAt} · {ORIGIN_LABEL[order.origin]}
              </p>
            </div>

            {(order.customer_name || order.customer_phone || order.customer_cpf) && (
              <div className="mb-2 border-b border-dashed border-[#8E7D71] pb-2 text-[10px]">
                {order.customer_name && (
                  <p>
                    <span className="font-bold">Cliente:</span>{" "}
                    {order.customer_name}
                  </p>
                )}
                {order.customer_phone && (
                  <p>
                    <span className="font-bold">Tel:</span> {order.customer_phone}
                  </p>
                )}
                {order.customer_cpf && (
                  <p>
                    <span className="font-bold">CPF Nota:</span>{" "}
                    {order.customer_cpf}
                  </p>
                )}
              </div>
            )}

            {order.fulfillment_type === "scheduled" && order.scheduled_for && (
              <div className="mb-2 border-b border-dashed border-[#8E7D71] pb-2 text-[10px]">
                <p className="font-bold">ENCOMENDA AGENDADA</p>
                <p>
                  Data:{" "}
                  {order.scheduled_for
                    .slice(0, 10)
                    .split("-")
                    .reverse()
                    .join("/")}{" "}
                  · Turno: {order.scheduled_slot ?? "-"}
                </p>
                <p>
                  Modalidade:{" "}
                  {order.scheduled_delivery_mode === "delivery"
                    ? "Entrega"
                    : "Retirada na Loja"}
                </p>
              </div>
            )}

            {order.delivery_address_json && (
              <div className="mb-2 border-b border-dashed border-[#8E7D71] pb-2 text-[10px]">
                <p className="font-bold">ENTREGA NO ENDEREÇO:</p>
                <p>
                  {order.delivery_address_json.street},{" "}
                  {order.delivery_address_json.number}
                  {order.delivery_address_json.complement
                    ? ` (${order.delivery_address_json.complement})`
                    : ""}
                </p>
                <p>
                  {order.delivery_address_json.neighborhood} —{" "}
                  {order.delivery_address_json.city}
                </p>
                {order.delivery_address_json.reference && (
                  <p>Ref: {order.delivery_address_json.reference}</p>
                )}
              </div>
            )}

            {/* Items */}
            <div className="border-b border-dashed border-[#8E7D71] pb-2">
              <div className="mb-1 flex justify-between text-[10px] font-bold">
                <span>QTD ITEM</span>
                <span>TOTAL</span>
              </div>
              <div className="space-y-1.5">
                {order.items.map((item) => (
                  <div key={item.id}>
                    <div className="flex justify-between gap-2">
                      <span className="flex-1">
                        {item.quantity}x{" "}
                        {item.pdv_code ? `[${item.pdv_code}] ` : ""}
                        {item.product_name}
                      </span>
                      <span className="shrink-0 font-bold">
                        {formatBRL(item.total_price)}
                      </span>
                    </div>
                    {item.addons_json?.length > 0 && (
                      <p className="pl-3 text-[9px] text-[#5C493E]">
                        + {item.addons_json.map((a) => a.item_name).join(", ")}
                      </p>
                    )}
                    {item.notes && (
                      <p className="pl-3 text-[9px] italic">Obs: {item.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="mt-2 space-y-1 border-b border-dashed border-[#8E7D71] pb-2">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatBRL(order.subtotal)}</span>
              </div>
              {order.delivery_fee > 0 && (
                <div className="flex justify-between">
                  <span>Taxa Entrega</span>
                  <span>{formatBRL(order.delivery_fee)}</span>
                </div>
              )}
              {order.discount > 0 && (
                <div className="flex justify-between">
                  <span>Desconto</span>
                  <span>- {formatBRL(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-xs font-bold">
                <span>VALOR TOTAL</span>
                <span>{formatBRL(order.total)}</span>
              </div>
              <div className="flex justify-between text-[10px]">
                <span>Pagamento</span>
                <span>{PAYMENT_LABEL[order.payment_method]}</span>
              </div>
              {changeAmount > 0 && (
                <div className="flex justify-between text-[10px]">
                  <span>
                    Recebido {formatBRL(order.change_for ?? 0)} · Troco
                  </span>
                  <span className="font-bold">{formatBRL(changeAmount)}</span>
                </div>
              )}
            </div>

            {order.notes && (
              <div className="mt-2 border-b border-dashed border-[#8E7D71] pb-2 text-[10px]">
                <span className="font-bold">Observações:</span> {order.notes}
              </div>
            )}

            <div className="mt-3 text-center text-[10px]">
              <p className="font-bold">Obrigado pela preferência!</p>
              <p>Siga {store.instagram_handle}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CashRegisterReceiptModalProps {
  register: CashRegisterWithDetails;
  store: StoreSettings;
  onClose: () => void;
}

export function CashRegisterReceiptModal({
  register,
  store,
  onClose,
}: CashRegisterReceiptModalProps) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const openedAt = new Date(register.opened_at).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });
  const closedAt = register.closed_at
    ? new Date(register.closed_at).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      })
    : null;

  return (
    <div
      className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cash-receipt-modal-title"
        className="print-modal-shell flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-bg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print flex items-center justify-between border-b border-border bg-surface px-5 py-3.5">
          <div>
            <p
              id="cash-receipt-modal-title"
              className="font-display text-xl font-bold text-ink"
            >
              Resumo de Caixa 80mm
            </p>
            <p className="font-mono text-xs text-muted">
              Caixa #{register.code} · {register.opened_by_name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-deep"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir 80mm
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-border p-2 text-muted hover:bg-bg hover:text-ink"
              aria-label="Fechar pré-visualização"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5">
          <div className="print-receipt-80mm mx-auto w-[304px] rounded-lg border border-border bg-[#FFFCF7] p-4 font-mono text-[11px] leading-relaxed text-[#1E1410] shadow-sm">
            <div className="text-center">
              <p className="text-xs font-bold uppercase">{store.store_name}</p>
              <p className="text-[10px]">FECHAMENTO / RESUMO DE CAIXA</p>
              <p className="text-[10px] font-bold">CAIXA #{register.code}</p>
            </div>

            <div className="my-2 border-y border-dashed border-[#8E7D71] py-1.5 text-[10px]">
              <p>Abertura: {openedAt}</p>
              <p>Operador: {register.opened_by_name}</p>
              {closedAt && <p>Fechamento: {closedAt}</p>}
              {register.closed_by_name && (
                <p>Fechado por: {register.closed_by_name}</p>
              )}
            </div>

            <div className="space-y-1 border-b border-dashed border-[#8E7D71] pb-2">
              <div className="flex justify-between">
                <span>Saldo Inicial (Dinheiro)</span>
                <span>{formatBRL(register.summary.opening_balance)}</span>
              </div>
              <div className="flex justify-between">
                <span>(+) Vendas Totais</span>
                <span>{formatBRL(register.summary.total_sales)}</span>
              </div>
              <div className="flex justify-between">
                <span>(+) Suprimentos</span>
                <span>{formatBRL(register.summary.total_supplies)}</span>
              </div>
              <div className="flex justify-between">
                <span>(-) Sangrias / Despesas</span>
                <span>{formatBRL(register.summary.total_outflows)}</span>
              </div>
            </div>

            <div className="my-2 space-y-1 border-b border-dashed border-[#8E7D71] pb-2">
              <p className="text-[10px] font-bold">VENDAS POR FORMA PAGTO</p>
              <div className="flex justify-between">
                <span>Dinheiro</span>
                <span>{formatBRL(register.summary.by_payment_method.dinheiro)}</span>
              </div>
              <div className="flex justify-between">
                <span>Pix</span>
                <span>{formatBRL(register.summary.by_payment_method.pix)}</span>
              </div>
              <div className="flex justify-between">
                <span>Cartão de Crédito</span>
                <span>{formatBRL(register.summary.by_payment_method.credito)}</span>
              </div>
              <div className="flex justify-between">
                <span>Cartão de Débito</span>
                <span>{formatBRL(register.summary.by_payment_method.debito)}</span>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between font-bold">
                <span>DINHEIRO EM GAVETA</span>
                <span>{formatBRL(register.summary.expected_cash_balance)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>TOTAL GERAL CAIXA</span>
                <span>{formatBRL(register.summary.expected_total_balance)}</span>
              </div>
              {register.reported_balance !== null && (
                <div className="flex justify-between text-[10px]">
                  <span>Conferido no Fechamento</span>
                  <span>{formatBRL(register.reported_balance)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
