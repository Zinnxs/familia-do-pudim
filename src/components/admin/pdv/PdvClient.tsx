"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserPlus,
  Vault,
  X,
} from "lucide-react";
import { OrderReceiptModal } from "@/components/admin/Receipt80mm";
import { formatBRL } from "@/lib/utils";
import type {
  CashRegisterWithDetails,
  Category,
  Order,
  OrderOrigin,
  PaymentMethod,
  Product,
  StoreSettings,
} from "@/types/database";

interface PdvCartAddon {
  id: string;
  groupName: string;
  name: string;
  price: number;
}

interface PdvCartLine {
  key: string;
  product: Product;
  quantity: number;
  addons: PdvCartAddon[];
  notes: string;
  unitTotal: number;
}

interface PdvClientProps {
  categories: Category[];
  products: Product[];
  store: StoreSettings;
  initialOpenRegister: CashRegisterWithDetails | null;
}

const ORIGIN_OPTIONS: { value: Exclude<OrderOrigin, "catalog">; label: string }[] = [
  { value: "pdv", label: "Balcão PDV" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "ifood", label: "iFood" },
  { value: "99food", label: "99Food" },
];

const FULFILLMENT_OPTIONS: {
  value: "counter" | "dine_in" | "pickup" | "delivery";
  label: string;
}[] = [
  { value: "counter", label: "Balcão" },
  { value: "dine_in", label: "Na Loja" },
  { value: "pickup", label: "Retirada" },
  { value: "delivery", label: "Entrega" },
];

const PAYMENT_OPTIONS: {
  value: Exclude<PaymentMethod, "combinado">;
  label: string;
}[] = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "Pix" },
  { value: "credito", label: "Crédito" },
  { value: "debito", label: "Débito" },
];

export function PdvClient({
  categories,
  products,
  store,
  initialOpenRegister,
}: PdvClientProps) {
  const [openRegister, setOpenRegister] = useState(initialOpenRegister);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [lines, setLines] = useState<PdvCartLine[]>([]);
  const [origin, setOrigin] = useState<Exclude<OrderOrigin, "catalog">>("pdv");
  const [fulfillment, setFulfillment] = useState<
    "counter" | "dine_in" | "pickup" | "delivery"
  >("counter");
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentMethod, "combinado">>("dinheiro");
  const [receivedCash, setReceivedCash] = useState<string>("");
  const [discountInput, setDiscountInput] = useState<string>("0");
  const [deliveryFeeInput, setDeliveryFeeInput] = useState<string>("0");
  const [requestNfce, setRequestNfce] = useState<boolean>(true);

  const [showCustomerBox, setShowCustomerBox] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerCpf, setCustomerCpf] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  // Optional Addon Modal when clicked product has addon_groups
  const [addonProduct, setAddonProduct] = useState<Product | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [addonNotes, setAddonNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const activeProducts = useMemo(
    () => products.filter((p) => p.is_active && p.show_in_pdv),
    [products]
  );

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCategory !== "all" && p.category_id !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.pdv_code.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, selectedCategory, search]);

  const subtotal = useMemo(
    () =>
      Number(
        lines
          .reduce((acc, l) => acc + l.unitTotal * l.quantity, 0)
          .toFixed(2)
      ),
    [lines]
  );
  const discount = Math.max(0, Number(discountInput.replace(",", ".")) || 0);
  const deliveryFee =
    fulfillment === "delivery"
      ? Math.max(0, Number(deliveryFeeInput.replace(",", ".")) || 0)
      : 0;
  const total = Math.max(0, Number((subtotal + deliveryFee - discount).toFixed(2)));
  const cashReceivedNum = Number(receivedCash.replace(",", ".")) || 0;
  const changeAmount =
    paymentMethod === "dinheiro" && cashReceivedNum > total
      ? Number((cashReceivedNum - total).toFixed(2))
      : 0;

  const pushProductToLines = useCallback(
    (product: Product, addons: PdvCartAddon[] = [], notes = "") => {
      const addonKey = addons
        .map((a) => a.id)
        .sort()
        .join(",");
      const lineKey = `${product.id}::${addonKey}::${notes.trim()}`;
      const addonsSum = addons.reduce((s, a) => s + a.price, 0);
      const unitTotal = Number((product.sale_price + addonsSum).toFixed(2));

      setLines((prev) => {
        const idx = prev.findIndex((l) => l.key === lineKey);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
          return next;
        }
        return [
          ...prev,
          {
            key: lineKey,
            product,
            quantity: 1,
            addons,
            notes: notes.trim(),
            unitTotal,
          },
        ];
      });
    },
    []
  );

  function handleProductClick(product: Product) {
    const hasActiveAddons = (product.addon_groups ?? []).some((g) =>
      g.items.some((i) => i.is_active)
    );
    if (hasActiveAddons) {
      setAddonProduct(product);
      setSelectedAddonIds([]);
      setAddonNotes("");
      return;
    }
    pushProductToLines(product);
  }

  function handleConfirmAddonProduct() {
    if (!addonProduct) return;
    const chosen: PdvCartAddon[] = [];
    for (const g of addonProduct.addon_groups ?? []) {
      for (const it of g.items) {
        if (selectedAddonIds.includes(it.id)) {
          chosen.push({
            id: it.id,
            groupName: g.name,
            name: it.name,
            price: it.price,
          });
        }
      }
    }
    pushProductToLines(addonProduct, chosen, addonNotes);
    setAddonProduct(null);
  }

  function updateQty(key: string, delta: number) {
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0)
    );
  }

  const handleFinalizeSale = useCallback(async () => {
    if (lines.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/pdv/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin,
          fulfillment_type: fulfillment,
          customer_name: customerName.trim() || undefined,
          customer_phone: customerPhone.trim() || undefined,
          customer_cpf: customerCpf.trim() || undefined,
          payment_method: paymentMethod,
          change_for:
            paymentMethod === "dinheiro" && cashReceivedNum > 0
              ? cashReceivedNum
              : null,
          discount,
          delivery_fee: deliveryFee,
          notes: orderNotes.trim() || undefined,
          items: lines.map((l) => ({
            product_id: l.product.id,
            quantity: l.quantity,
            addon_item_ids: l.addons.map((a) => a.id),
            notes: l.notes || undefined,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao registrar venda.");
        return;
      }

      const createdOrder = json.order as Order;
      setLastOrder(createdOrder);
      setLines([]);
      setReceivedCash("");
      setDiscountInput("0");
      setDeliveryFeeInput("0");
      setCustomerName("");
      setCustomerPhone("");
      setCustomerCpf("");
      setOrderNotes("");
      setShowCustomerBox(false);

      // Refresh open register summary silently
      const regRes = await fetch("/api/admin/cash-register");
      if (regRes.ok) {
        const regJson = await regRes.json();
        setOpenRegister(regJson.openRegister ?? null);
      }
    } catch {
      setError("Falha de conexão ao finalizar venda.");
    } finally {
      setSubmitting(false);
    }
  }, [
    lines,
    submitting,
    origin,
    fulfillment,
    customerName,
    customerPhone,
    customerCpf,
    paymentMethod,
    cashReceivedNum,
    discount,
    deliveryFee,
    orderNotes,
  ]);

  // Keyboard shortcuts: F2 finalize, ESC clear search
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        void handleFinalizeSale();
      } else if (e.key === "Escape") {
        setSearch("");
        setAddonProduct(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleFinalizeSale]);

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactCode = activeProducts.find(
      (p) => p.pdv_code.trim().toLowerCase() === q
    );
    const target =
      exactCode ?? (visibleProducts.length === 1 ? visibleProducts[0] : null);
    if (target) {
      handleProductClick(target);
      setSearch("");
    }
  }

  return (
    <>
      <div className="no-print space-y-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold text-ink">
              PDV Rápido (Balcão)
            </h1>
            <p className="text-sm text-[#5C493E]">
              Busque por nome ou Código PDV · <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs">Enter</kbd> adiciona ·{" "}
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs">F2</kbd> finaliza venda
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {openRegister ? (
              <Link
                href="/admin/caixa"
                className="inline-flex items-center gap-2 rounded-full bg-[#E8F5E9] px-3.5 py-1.5 text-xs font-semibold text-success"
              >
                <span className="h-2 w-2 rounded-full bg-success" />
                Caixa #{openRegister.code} Aberto ·{" "}
                {formatBRL(openRegister.summary.expected_total_balance)}
              </Link>
            ) : (
              <Link
                href="/admin/caixa"
                className="inline-flex items-center gap-2 rounded-full border border-warning/40 bg-[#FEF3C7] px-3.5 py-1.5 text-xs font-semibold text-warning hover:bg-[#FDE68A]"
              >
                <Vault className="h-3.5 w-3.5" />
                Caixa fechado — Abrir caixa antes de iniciar
              </Link>
            )}
          </div>
        </div>

        {/* Last Order Success Banner */}
        {lastOrder && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success/30 bg-[#E8F5E9] px-4 py-3 text-sm text-ink">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-success" />
              <div>
                <span className="font-bold">
                  Venda {lastOrder.public_code} registrada com sucesso!
                </span>{" "}
                <span className="font-mono text-xs text-[#5C493E]">
                  Total {formatBRL(lastOrder.total)} ·{" "}
                  {lastOrder.status === "finalizado"
                    ? "Lançada no caixa"
                    : "Enviada para fila de pedidos"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintOrder(lastOrder)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-deep"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir Cupom 80mm
              </button>
              <button
                type="button"
                onClick={() => setLastOrder(null)}
                className="cursor-pointer rounded-lg p-1 text-[#5C493E] hover:bg-black/5"
                aria-label="Fechar aviso"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Two Column PDV Workspace */}
        <div className="grid gap-5 xl:grid-cols-[1fr_410px]">
          {/* LEFT: Search, Categories & Product Grid */}
          <div className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-accent" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Digite o Código PDV (ex: 232, 271) ou nome do produto..."
                className="w-full rounded-2xl border-2 border-accent/60 bg-surface py-3.5 pr-12 pl-11 text-sm font-medium text-ink shadow-xs outline-none transition focus:border-primary"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === "all"
                    ? "bg-primary text-white"
                    : "border border-border bg-surface text-[#5C493E] hover:border-primary/40"
                }`}
              >
                Todos ({activeProducts.length})
              </button>
              {categories
                .filter((c) => c.active)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedCategory === cat.id
                        ? "bg-primary text-white"
                        : "border border-border bg-surface text-[#5C493E] hover:border-primary/40"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
            </div>

            {/* Grid of Products */}
            {visibleProducts.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
                Nenhum produto encontrado para &ldquo;{search}&rdquo;.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visibleProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleProductClick(product)}
                    className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-border bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md"
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded-md bg-[#F3E8CE] px-2 py-0.5 font-mono text-[11px] font-bold text-accent-hover">
                          {product.pdv_code
                            ? `PDV ${product.pdv_code}`
                            : "SEM CÓD."}
                        </span>
                        <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-bold text-primary group-hover:bg-primary group-hover:text-white">
                          +1
                        </span>
                      </div>
                      <p className="line-clamp-2 text-sm font-semibold text-ink">
                        {product.name}
                      </p>
                    </div>
                    <p className="mt-3 font-mono text-base font-bold text-brand-deep">
                      {formatBRL(product.sale_price)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Fixed Order Slip (Comanda) */}
          <aside className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-sm xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)]">
            <div className="space-y-4 overflow-y-auto pr-0.5">
              {/* Optional Customer Banner */}
              <div className="rounded-xl border border-success/25 bg-[#E8F5E9] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-success">
                    ✓ Cliente não obrigatório
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCustomerBox((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {showCustomerBox ? "Ocultar" : "Vincular cliente / CPF"}
                    {showCustomerBox ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>

                {showCustomerBox && (
                  <div className="mt-2.5 space-y-2 border-t border-success/20 pt-2.5">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nome do cliente (opcional)"
                      className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="WhatsApp (opcional)"
                        className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                      />
                      <input
                        type="text"
                        value={customerCpf}
                        onChange={(e) => setCustomerCpf(e.target.value)}
                        placeholder="CPF na Nota (opc.)"
                        className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Origin & Fulfillment */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                  Origem & Atendimento
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {ORIGIN_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setOrigin(opt.value)}
                      className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        origin === opt.value
                          ? "border-ink bg-ink text-white"
                          : "border-border bg-bg text-[#5C493E] hover:border-primary/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {FULFILLMENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFulfillment(opt.value)}
                      className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                        fulfillment === opt.value
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-surface text-[#5C493E]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cart Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                    Itens da Comanda ({lines.reduce((s, l) => s + l.quantity, 0)})
                  </p>
                  {lines.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLines([])}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-danger hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      Limpar
                    </button>
                  )}
                </div>

                {lines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-bg/60 px-4 py-7 text-center">
                    <ShoppingBag className="mx-auto h-6 w-6 text-muted" />
                    <p className="mt-1.5 text-xs text-muted">
                      Clique nos produtos ao lado ou digite o Código PDV.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-border bg-bg p-2.5">
                    {lines.map((line) => (
                      <div
                        key={line.key}
                        className="flex items-start justify-between gap-2 rounded-lg bg-surface p-2.5 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink">
                            {line.product.pdv_code && (
                              <span className="mr-1 font-mono text-[10px] text-accent">
                                [{line.product.pdv_code}]
                              </span>
                            )}
                            {line.product.name}
                          </p>
                          {line.addons.length > 0 && (
                            <p className="text-[10px] text-[#5C493E]">
                              + {line.addons.map((a) => a.name).join(", ")}
                            </p>
                          )}
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-brand-deep">
                            {formatBRL(line.unitTotal * line.quantity)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQty(line.key, -1)}
                            className="cursor-pointer rounded-md border border-border bg-bg p-1 text-ink hover:bg-border/40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-mono text-xs font-bold">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(line.key, 1)}
                            className="cursor-pointer rounded-md border border-border bg-bg p-1 text-ink hover:bg-border/40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Delivery Fee / Discount / Notes */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#5C493E]">
                    Desconto (R$)
                  </label>
                  <input
                    type="text"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                  />
                </div>
                {fulfillment === "delivery" ? (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5C493E]">
                      Taxa Entrega (R$)
                    </label>
                    <input
                      type="text"
                      value={deliveryFeeInput}
                      onChange={(e) => setDeliveryFeeInput(e.target.value)}
                      className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5C493E]">
                      Observação rápida
                    </label>
                    <input
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Ex: Sem calda..."
                      className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
                  <CreditCard className="h-3.5 w-3.5" />
                  Forma de Pagamento
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAYMENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPaymentMethod(opt.value)}
                      className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                        paymentMethod === opt.value
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-bg text-[#5C493E]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === "dinheiro" && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#5C493E]">Recebido R$</span>
                      <input
                        type="text"
                        value={receivedCash}
                        onChange={(e) => setReceivedCash(e.target.value)}
                        placeholder={total.toFixed(2)}
                        className="w-20 rounded-md border border-border bg-surface px-2 py-1 font-mono text-xs font-bold outline-none focus:border-primary"
                      />
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-[#5C493E]">Troco: </span>
                      <span className="font-mono text-xs font-bold text-success">
                        {formatBRL(changeAmount)}
                      </span>
                    </div>
                  </div>
                )}

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-accent/40 bg-[#F3E8CE]/60 px-3 py-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-brand-deep">
                    <input
                      type="checkbox"
                      checked={requestNfce}
                      onChange={(e) => setRequestNfce(e.target.checked)}
                      className="accent-primary"
                    />
                    Emitir NFC-e (SEFAZ-RJ)
                  </span>
                  <span className="text-[10px] font-medium text-accent-hover">
                    Integração Sprint 4
                  </span>
                </label>
              </div>
            </div>

            {/* Footer Totals & Submit */}
            <div className="mt-4 space-y-3 border-t border-border pt-3">
              {error && (
                <p className="rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-danger">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C493E]">
                  {fulfillment === "counter" || fulfillment === "dine_in"
                    ? "Total da Venda (Balcão)"
                    : "Total do Pedido"}
                </span>
                <span className="font-mono text-2xl font-bold text-brand-deep">
                  {formatBRL(total)}
                </span>
              </div>

              <button
                type="button"
                disabled={lines.length === 0 || submitting}
                onClick={() => void handleFinalizeSale()}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl bg-success px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#236426] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="flex items-center gap-2">
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Receipt className="h-4 w-4" />
                  )}
                  Finalizar Venda [F2]
                </span>
                <span className="font-mono">{formatBRL(total)}</span>
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* Add-on Modal for PDV products */}
      {addonProduct && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setAddonProduct(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-accent">
                  <Sparkles className="h-3 w-3" /> Complementos
                </p>
                <h2 className="font-display text-2xl font-bold text-ink">
                  {addonProduct.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddonProduct(null)}
                className="cursor-pointer rounded-lg p-1 text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-4 overflow-y-auto">
              {(addonProduct.addon_groups ?? []).map((grp) => (
                <div key={grp.id} className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#5C493E]">
                    {grp.name}
                  </p>
                  {grp.items
                    .filter((i) => i.is_active)
                    .map((item) => {
                      const checked = selectedAddonIds.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                            checked
                              ? "border-primary bg-bg"
                              : "border-border bg-surface"
                          }`}
                        >
                          <span className="flex items-center gap-2 font-medium text-ink">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedAddonIds((prev) =>
                                  prev.includes(item.id)
                                    ? prev.filter((id) => id !== item.id)
                                    : [...prev, item.id]
                                )
                              }
                              className="accent-primary"
                            />
                            {item.name}
                          </span>
                          <span className="font-mono font-bold text-primary">
                            + {formatBRL(item.price)}
                          </span>
                        </label>
                      );
                    })}
                </div>
              ))}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C493E]">
                  Observação do item
                </label>
                <input
                  type="text"
                  value={addonNotes}
                  onChange={(e) => setAddonNotes(e.target.value)}
                  placeholder="Ex: Embalar para presente..."
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddonProduct(null)}
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-[#5C493E]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAddonProduct}
                className="cursor-pointer rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white hover:bg-brand-deep"
              >
                Adicionar à Comanda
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
