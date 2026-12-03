"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
import { useHorizontalScroll } from "@/lib/use-horizontal-scroll";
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

function createIntentKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pdv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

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
  const pdvCatScroll = useHorizontalScroll<HTMLDivElement>({
    depsKey: categories.length,
    stepRatio: 0.72,
    minStepPx: 180,
  });

  const [lines, setLines] = useState<PdvCartLine[]>([]);
  const [saleIntentKey, setSaleIntentKey] = useState<string>(() => createIntentKey());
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

      setSaleIntentKey(createIntentKey());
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
    setSaleIntentKey(createIntentKey());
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
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": saleIntentKey,
        },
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
      setSaleIntentKey(createIntentKey());
      setReceivedCash("");
      setDiscountInput("0");
      setDeliveryFeeInput("0");
      setCustomerName("");
      setCustomerPhone("");
      setCustomerCpf("");
      setOrderNotes("");
      setShowCustomerBox(false);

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
    saleIntentKey,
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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        void handleFinalizeSale();
      } else if (e.key === "Escape") {
        if (addonProduct) {
          setAddonProduct(null);
        } else {
          setSearch("");
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleFinalizeSale, addonProduct]);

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

  const totalItemsCount = lines.reduce((s, l) => s + l.quantity, 0);

  return (
    <>
      <div className="no-print flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 lg:h-full lg:overflow-hidden">
        {/* Compact Top Header */}
        <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-2xl font-bold leading-none text-ink">
              PDV Rápido (Balcão)
            </h1>
            <p className="text-xs text-muted">
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px]">
                Enter
              </kbd>{" "}
              adiciona ·{" "}
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px]">
                F2
              </kbd>{" "}
              finaliza ·{" "}
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px]">
                Esc
              </kbd>{" "}
              limpa
            </p>
          </div>

          <div className="flex items-center gap-2">
            {openRegister ? (
              <Link
                href="/admin/caixa"
                className="inline-flex items-center gap-2 rounded-full border border-success/25 bg-[#E8F5E9] px-3 py-1 text-xs font-semibold text-success-ink"
              >
                <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                Caixa #{openRegister.code} Aberto ·{" "}
                <span className="font-mono">
                  {formatBRL(openRegister.summary.expected_total_balance)}
                </span>
              </Link>
            ) : (
              <Link
                href="/admin/caixa"
                className="inline-flex items-center gap-2 rounded-full border border-warning/40 bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-warning-ink hover:bg-[#FDE68A]"
              >
                <Vault className="h-3.5 w-3.5" aria-hidden="true" />
                Caixa fechado — Abrir caixa
              </Link>
            )}
          </div>
        </div>

        {/* Last Order Success Banner */}
        {lastOrder && (
          <div
            role="status"
            aria-live="polite"
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-success/30 bg-[#E8F5E9] px-3.5 py-2 text-xs text-ink"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success-ink" />
              <span>
                <strong>Venda {lastOrder.public_code} registrada!</strong> Total{" "}
                <span className="font-mono font-bold">
                  {formatBRL(lastOrder.total)}
                </span>
                {lastOrder.status === "finalizado"
                  ? " · Lançada no caixa"
                  : " · Enviada p/ pedidos"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintOrder(lastOrder)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white hover:bg-brand-deep"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir 80mm
              </button>
              <button
                type="button"
                onClick={() => setLastOrder(null)}
                aria-label="Fechar aviso de venda registrada"
                className="cursor-pointer rounded-lg p-1 text-muted hover:bg-black/5 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Two Column Desktop App Workspace */}
        <div className="grid min-w-0 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_330px] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_370px]">
          {/* LEFT: Search, Categories & Scrollable Product Grid */}
          <section
            aria-label="Catálogo rápido do PDV"
            className="flex min-w-0 flex-col gap-2.5 overflow-hidden lg:h-full lg:min-h-0"
          >
            <div className="relative shrink-0">
              <label htmlFor="pdv-search" className="sr-only">
                Buscar produto por Código PDV ou nome
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-accent-ink"
                aria-hidden="true"
              />
              <input
                id="pdv-search"
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Digite o Código PDV (ex: 232, 271) ou nome do produto..."
                className="w-full rounded-xl border-2 border-accent/60 bg-surface py-2 pr-10 pl-10 text-sm font-medium text-ink shadow-xs outline-none transition focus:border-primary"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Limpar busca de produto"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Category Pills with Horizontal Arrows */}
            <div className="flex w-full min-w-0 shrink-0 items-center gap-1.5">
              {pdvCatScroll.hasOverflow && (
                <button
                  type="button"
                  onClick={() => pdvCatScroll.scrollByDirection("left")}
                  disabled={!pdvCatScroll.canScrollLeft}
                  aria-label="Ver categorias anteriores do PDV"
                  title="Categorias anteriores"
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-brand-deep transition hover:border-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-border disabled:hover:bg-surface disabled:hover:text-muted"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              <div className="relative min-w-0 flex-1">
                {pdvCatScroll.canScrollLeft && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-bg/95 to-transparent"
                  />
                )}
                <div
                  ref={pdvCatScroll.scrollRef}
                  role="group"
                  aria-label="Filtrar por categoria"
                  {...pdvCatScroll.pointerHandlers}
                  className={`no-scrollbar flex w-full min-w-0 gap-1.5 overflow-x-auto pb-0.5 select-none ${
                    pdvCatScroll.isDragging ? "cursor-grabbing" : ""
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={selectedCategory === "all"}
                    onClick={() => setSelectedCategory("all")}
                    className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selectedCategory === "all"
                        ? "bg-primary text-white"
                        : "border border-border bg-surface text-muted hover:border-primary/40 hover:text-ink"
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
                        aria-pressed={selectedCategory === cat.id}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                          selectedCategory === cat.id
                            ? "bg-primary text-white"
                            : "border border-border bg-surface text-muted hover:border-primary/40 hover:text-ink"
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                </div>
                {pdvCatScroll.canScrollRight && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-bg/95 to-transparent"
                  />
                )}
              </div>

              {pdvCatScroll.hasOverflow && (
                <button
                  type="button"
                  onClick={() => pdvCatScroll.scrollByDirection("right")}
                  disabled={!pdvCatScroll.canScrollRight}
                  aria-label="Ver próximas categorias do PDV"
                  title="Próximas categorias"
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-brand-deep transition hover:border-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-border disabled:hover:bg-surface disabled:hover:text-muted"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Scrollable Grid */}
            <div className="min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
              {visibleProducts.length === 0 ? (
                <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                  Nenhum produto encontrado para &ldquo;{search}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 2xl:grid-cols-4">
                  {visibleProducts.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => handleProductClick(product)}
                      className="group flex cursor-pointer flex-col justify-between rounded-xl border border-border bg-surface p-3 text-left transition hover:border-accent hover:shadow-sm"
                    >
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-1.5">
                          <span className="rounded bg-[#F3E8CE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-ink">
                            {product.pdv_code
                              ? `PDV ${product.pdv_code}`
                              : "SEM CÓD."}
                          </span>
                          <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-bold text-primary group-hover:bg-primary group-hover:text-white">
                            +1
                          </span>
                        </div>
                        <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
                          {product.name}
                        </p>
                      </div>
                      <p className="mt-2 font-mono text-sm font-bold text-brand-deep">
                        {formatBRL(product.sale_price)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT: Viewport-Locked Order Slip (Comanda) */}
          <aside
            aria-label="Comanda da venda atual"
            className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface p-3 shadow-sm lg:h-full lg:min-h-0"
          >
            {/* Top Controls (Compact, fixed) */}
            <div className="shrink-0 space-y-2">
              <div className="rounded-xl border border-success/25 bg-[#E8F5E9] px-3 py-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-success-ink">
                    ✓ Cliente não obrigatório
                  </span>
                  <button
                    type="button"
                    aria-expanded={showCustomerBox}
                    onClick={() => setShowCustomerBox((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {showCustomerBox ? "Ocultar" : "Vincular cliente"}
                    {showCustomerBox ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>

                {showCustomerBox && (
                  <div className="mt-2 space-y-1.5 border-t border-success/20 pt-2">
                    <label htmlFor="pdv-customer-name" className="sr-only">
                      Nome do cliente
                    </label>
                    <input
                      id="pdv-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nome do cliente (opcional)"
                      className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label htmlFor="pdv-customer-phone" className="sr-only">
                          WhatsApp do cliente
                        </label>
                        <input
                          id="pdv-customer-phone"
                          type="text"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="WhatsApp (opc.)"
                          className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                      </div>
                      <div>
                        <label htmlFor="pdv-customer-cpf" className="sr-only">
                          CPF na Nota
                        </label>
                        <input
                          id="pdv-customer-cpf"
                          type="text"
                          value={customerCpf}
                          onChange={(e) => setCustomerCpf(e.target.value)}
                          placeholder="CPF Nota (opc.)"
                          className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="pdv-origin"
                    className="mb-0.5 block text-[11px] font-semibold text-muted"
                  >
                    Origem
                  </label>
                  <select
                    id="pdv-origin"
                    value={origin}
                    onChange={(e) =>
                      setOrigin(
                        e.target.value as Exclude<OrderOrigin, "catalog">
                      )
                    }
                    className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-semibold text-ink outline-none focus:border-primary"
                  >
                    {ORIGIN_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pdv-fulfillment"
                    className="mb-0.5 block text-[11px] font-semibold text-muted"
                  >
                    Atendimento
                  </label>
                  <select
                    id="pdv-fulfillment"
                    value={fulfillment}
                    onChange={(e) =>
                      setFulfillment(
                        e.target.value as
                          | "counter"
                          | "dine_in"
                          | "pickup"
                          | "delivery"
                      )
                    }
                    className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs font-semibold text-ink outline-none focus:border-primary"
                  >
                    {FULFILLMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <span className="text-xs font-bold text-ink">
                  Itens da Comanda ({totalItemsCount})
                </span>
                {lines.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLines([]);
                      setSaleIntentKey(createIntentKey());
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-danger hover:underline"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Limpar
                  </button>
                )}
              </div>
            </div>

            {/* Middle: Only Scrollable Zone in Comanda */}
            <div className="my-2 min-h-[110px] flex-1 overflow-y-auto pr-0.5">
              {lines.length === 0 ? (
                <div className="flex h-full min-h-[110px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-bg/60 px-3 py-4 text-center">
                  <ShoppingBag className="h-5 w-5 text-muted" aria-hidden="true" />
                  <p className="mt-1 text-xs text-muted">
                    Clique nos produtos ou digite o Código PDV.
                  </p>
                </div>
              ) : (
                <ul className="space-y-1.5 rounded-xl border border-border bg-bg p-2">
                  {lines.map((line) => (
                    <li
                      key={line.key}
                      className="flex items-center justify-between gap-2 rounded-lg bg-surface p-2 shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">
                          {line.product.pdv_code && (
                            <span className="mr-1 font-mono text-[10px] text-accent-ink">
                              [{line.product.pdv_code}]
                            </span>
                          )}
                          {line.product.name}
                        </p>
                        {line.addons.length > 0 && (
                          <p className="truncate text-[10px] text-muted">
                            + {line.addons.map((a) => a.name).join(", ")}
                          </p>
                        )}
                        <p className="font-mono text-[11px] font-bold text-brand-deep">
                          {formatBRL(line.unitTotal * line.quantity)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateQty(line.key, -1)}
                          aria-label={`Diminuir quantidade de ${line.product.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border bg-bg text-ink hover:bg-border/40"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-5 text-center font-mono text-xs font-bold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.key, 1)}
                          aria-label={`Aumentar quantidade de ${line.product.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border bg-bg text-ink hover:bg-border/40"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Bottom Payment & Finalize (Always Visible) */}
            <div className="shrink-0 space-y-2 border-t border-border pt-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="pdv-discount"
                    className="mb-0.5 block text-[11px] font-semibold text-muted"
                  >
                    Desconto (R$)
                  </label>
                  <input
                    id="pdv-discount"
                    type="text"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-full rounded-lg border border-border bg-bg px-2.5 py-1 font-mono text-xs outline-none focus:border-primary"
                  />
                </div>
                {fulfillment === "delivery" ? (
                  <div>
                    <label
                      htmlFor="pdv-delivery-fee"
                      className="mb-0.5 block text-[11px] font-semibold text-muted"
                    >
                      Taxa Entrega (R$)
                    </label>
                    <input
                      id="pdv-delivery-fee"
                      type="text"
                      value={deliveryFeeInput}
                      onChange={(e) => setDeliveryFeeInput(e.target.value)}
                      className="w-full rounded-lg border border-border bg-bg px-2.5 py-1 font-mono text-xs outline-none focus:border-primary"
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="pdv-notes"
                      className="mb-0.5 block text-[11px] font-semibold text-muted"
                    >
                      Observação
                    </label>
                    <input
                      id="pdv-notes"
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Ex: Sem calda..."
                      className="w-full rounded-lg border border-border bg-bg px-2.5 py-1 text-xs outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                  <CreditCard className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Pagamento
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAYMENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={paymentMethod === opt.value}
                      onClick={() => setPaymentMethod(opt.value)}
                      className={`cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                        paymentMethod === opt.value
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-bg text-muted hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === "dinheiro" && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="pdv-cash-received" className="text-[11px] text-muted">
                        Recebido R$
                      </label>
                      <input
                        id="pdv-cash-received"
                        type="text"
                        value={receivedCash}
                        onChange={(e) => setReceivedCash(e.target.value)}
                        placeholder={total.toFixed(2)}
                        className="w-20 rounded border border-border bg-surface px-2 py-0.5 font-mono text-xs font-bold outline-none focus:border-primary"
                      />
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-muted">Troco: </span>
                      <span className="font-mono text-xs font-bold text-success-ink">
                        {formatBRL(changeAmount)}
                      </span>
                    </div>
                  </div>
                )}

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-accent/40 bg-[#F3E8CE]/60 px-2.5 py-1.5">
                  <span className="flex items-center gap-2 text-xs font-semibold text-brand-deep">
                    <input
                      type="checkbox"
                      checked={requestNfce}
                      onChange={(e) => setRequestNfce(e.target.checked)}
                      className="accent-primary"
                    />
                    Emitir NFC-e (SEFAZ-RJ)
                  </span>
                  <span className="text-[10px] font-semibold text-accent-ink">
                    Sprint 4
                  </span>
                </label>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-medium text-danger"
                >
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={lines.length === 0 || submitting}
                onClick={() => void handleFinalizeSale()}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl bg-success px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-success-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="flex items-center gap-2">
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Receipt className="h-4 w-4" aria-hidden="true" />
                  )}
                  Finalizar Venda [F2]
                </span>
                <span className="font-mono text-base">{formatBRL(total)}</span>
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
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdv-addon-modal-title"
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-accent-ink">
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> Complementos
                </p>
                <h2
                  id="pdv-addon-modal-title"
                  className="font-display text-2xl font-bold text-ink"
                >
                  {addonProduct.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddonProduct(null)}
                aria-label="Fechar seleção de complementos"
                className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-bg hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-4 overflow-y-auto">
              {(addonProduct.addon_groups ?? []).map((grp) => (
                <div key={grp.id} className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">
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
                <label
                  htmlFor="pdv-addon-notes"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Observação do item
                </label>
                <input
                  id="pdv-addon-notes"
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
                className="cursor-pointer rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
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
