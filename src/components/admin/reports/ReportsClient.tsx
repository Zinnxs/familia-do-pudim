"use client";

import { useCallback, useMemo, useState } from "react";
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Receipt,
  Search,
  TrendingUp,
  Vault,
} from "lucide-react";
import {
  CashRegisterReceiptModal,
  OrderReceiptModal,
} from "@/components/admin/Receipt80mm";
import { useHorizontalScroll } from "@/lib/use-horizontal-scroll";
import { formatBRL } from "@/lib/utils";
import type {
  CashRegisterWithDetails,
  ManagementReportsSnapshot,
  Order,
  OrderOrigin,
  OrderStatus,
  PaymentMethod,
} from "@/types/database";

type ReportTabKey =
  | "best_sellers"
  | "orders_history"
  | "items_history"
  | "cash_history"
  | "financial_summary";

type StatusScope = "valid" | "finalizado" | "all";
type GroupByMode = "day" | "month";

const TABS: { key: ReportTabKey; label: string; description: string }[] = [
  {
    key: "best_sellers",
    label: "Mais Vendidos",
    description: "Ranking de saída e margem por produto (sem controle de estoque)",
  },
  {
    key: "orders_history",
    label: "Histórico de Pedidos",
    description: "Todos os pedidos do período com canal, pagamento e cupom 80mm",
  },
  {
    key: "items_history",
    label: "Itens Vendidos",
    description: "Detalhamento item a item vendido com complementos e lucro",
  },
  {
    key: "cash_history",
    label: "Histórico de Caixa",
    description: "Aberturas, sangrias, suprimentos, fechamentos e quebra de caixa",
  },
  {
    key: "financial_summary",
    label: "Resumo Financeiro",
    description: "Consolidado diário e mensal de faturamento, canais e lucros",
  },
];

const ORIGIN_LABELS: Record<OrderOrigin, string> = {
  pdv: "Balcão PDV",
  catalog: "Catálogo Online",
  whatsapp: "WhatsApp",
  ifood: "iFood",
  "99food": "99Food",
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  credito: "Crédito",
  debito: "Débito",
  combinado: "Combinado",
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  aguardando_autorizacao: "Aguard. Autoriz.",
  autorizado: "Autorizado",
  recusado: "Recusado",
  iniciado: "Iniciado",
  preparando: "Preparando",
  pronto: "Pronto",
  em_rota: "Em Rota",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

function todaySpDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatDateTimeBr(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function toSpDateKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

function formatBrDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function formatBrMonth(ym: string): string {
  const [y, m] = ym.split("-");
  return `${m}/${y}`;
}

function isOrderValid(status: OrderStatus): boolean {
  return status !== "cancelado" && status !== "recusado";
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

interface ReportsClientProps {
  initialData: ManagementReportsSnapshot;
}

export function ReportsClient({ initialData }: ReportsClientProps) {
  const [snapshot, setSnapshot] = useState<ManagementReportsSnapshot>(initialData);
  const [fromDate, setFromDate] = useState(initialData.from);
  const [toDate, setToDate] = useState(initialData.to);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ReportTabKey>("best_sellers");
  const [originFilter, setOriginFilter] = useState<"all" | OrderOrigin>("all");
  const [statusScope, setStatusScope] = useState<StatusScope>("valid");
  const [searchQuery, setSearchQuery] = useState("");
  const [groupBy, setGroupBy] = useState<GroupByMode>("day");

  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [printRegister, setPrintRegister] =
    useState<CashRegisterWithDetails | null>(null);

  const tabScroll = useHorizontalScroll<HTMLDivElement>({
    depsKey: TABS.length,
    stepRatio: 0.72,
    minStepPx: 180,
  });

  const loadRange = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as ManagementReportsSnapshot & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Não foi possível carregar os relatórios.");
      }
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar.");
    } finally {
      setLoading(false);
    }
  }, []);

  function applyPreset(preset: "today" | "yesterday" | "7d" | "month" | "30d" | "year") {
    const today = todaySpDate();
    let nextFrom = today;
    let nextTo = today;
    if (preset === "yesterday") {
      nextFrom = addDaysIso(today, -1);
      nextTo = nextFrom;
    } else if (preset === "7d") {
      nextFrom = addDaysIso(today, -6);
    } else if (preset === "month") {
      nextFrom = `${today.slice(0, 7)}-01`;
    } else if (preset === "30d") {
      nextFrom = addDaysIso(today, -29);
    } else if (preset === "year") {
      nextFrom = `${today.slice(0, 4)}-01-01`;
    }
    setFromDate(nextFrom);
    setToDate(nextTo);
    void loadRange(nextFrom, nextTo);
  }

  // Orders filtered by origin + statusScope + search
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.orders.filter((o) => {
      if (originFilter !== "all" && o.origin !== originFilter) return false;
      if (statusScope === "valid" && !isOrderValid(o.status)) return false;
      if (statusScope === "finalizado" && o.status !== "finalizado") return false;
      if (q) {
        const matchOrder =
          o.public_code.toLowerCase().includes(q) ||
          String(o.order_number).includes(q) ||
          o.customer_name.toLowerCase().includes(q) ||
          o.customer_phone.toLowerCase().includes(q);
        const matchItem = o.items.some(
          (it) =>
            it.product_name.toLowerCase().includes(q) ||
            it.pdv_code.toLowerCase().includes(q) ||
            it.category_name.toLowerCase().includes(q)
        );
        if (!matchOrder && !matchItem) return false;
      }
      return true;
    });
  }, [snapshot.orders, originFilter, statusScope, searchQuery]);

  // All valid orders (for financial summary day/month even when statusScope === 'all')
  const validFilteredOrders = useMemo(
    () =>
      snapshot.orders.filter((o) => {
        if (originFilter !== "all" && o.origin !== originFilter) return false;
        if (!isOrderValid(o.status)) return false;
        return true;
      }),
    [snapshot.orders, originFilter]
  );

  // Executive KPIs
  const kpis = useMemo(() => {
    let grossRevenue = 0;
    let itemsRevenue = 0;
    let itemsCost = 0;
    let unitsSold = 0;
    const byPayment: Record<PaymentMethod, number> = {
      pix: 0,
      dinheiro: 0,
      credito: 0,
      debito: 0,
      combinado: 0,
    };
    const byOrigin: Record<OrderOrigin, number> = {
      pdv: 0,
      catalog: 0,
      whatsapp: 0,
      ifood: 0,
      "99food": 0,
    };

    for (const o of filteredOrders) {
      grossRevenue = Number((grossRevenue + o.total).toFixed(2));
      byPayment[o.payment_method] = Number(
        (byPayment[o.payment_method] + o.total).toFixed(2)
      );
      byOrigin[o.origin] = Number((byOrigin[o.origin] + o.total).toFixed(2));
      for (const it of o.items) {
        unitsSold += it.quantity;
        itemsRevenue = Number((itemsRevenue + it.total_price).toFixed(2));
        itemsCost = Number(
          (itemsCost + (it.unit_cost ?? 0) * it.quantity).toFixed(2)
        );
      }
    }

    const avgTicket =
      filteredOrders.length > 0
        ? Number((grossRevenue / filteredOrders.length).toFixed(2))
        : 0;
    const estimatedProfit = Number((itemsRevenue - itemsCost).toFixed(2));
    const marginPct =
      itemsRevenue > 0 ? (estimatedProfit / itemsRevenue) * 100 : 0;

    return {
      orderCount: filteredOrders.length,
      grossRevenue,
      avgTicket,
      unitsSold,
      estimatedProfit,
      marginPct,
      byPayment,
      byOrigin,
    };
  }, [filteredOrders]);

  // Report 1: Mais Vendidos (NO stock columns)
  const bestSellersRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        pdvCode: string;
        productName: string;
        categoryName: string;
        quantity: number;
        orderIds: Set<string>;
        revenue: number;
        cost: number;
      }
    >();

    for (const o of filteredOrders) {
      for (const it of o.items) {
        const key = `${it.product_id ?? it.product_name}::${it.pdv_code}`;
        const existing = map.get(key) ?? {
          key,
          pdvCode: it.pdv_code || "—",
          productName: it.product_name,
          categoryName: it.category_name || "Geral",
          quantity: 0,
          orderIds: new Set<string>(),
          revenue: 0,
          cost: 0,
        };
        existing.quantity += it.quantity;
        existing.orderIds.add(o.id);
        existing.revenue = Number((existing.revenue + it.total_price).toFixed(2));
        existing.cost = Number(
          (existing.cost + (it.unit_cost ?? 0) * it.quantity).toFixed(2)
        );
        map.set(key, existing);
      }
    }

    return Array.from(map.values())
      .map((r) => {
        const profit = Number((r.revenue - r.cost).toFixed(2));
        const margin = r.revenue > 0 ? (profit / r.revenue) * 100 : 0;
        const avgPrice = r.quantity > 0 ? r.revenue / r.quantity : 0;
        return {
          key: r.key,
          pdvCode: r.pdvCode,
          productName: r.productName,
          categoryName: r.categoryName,
          quantity: r.quantity,
          ordersCount: r.orderIds.size,
          avgPrice,
          revenue: r.revenue,
          cost: r.cost,
          profit,
          margin,
        };
      })
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue);
  }, [filteredOrders]);

  // Report 3: Histórico de Itens Vendidos
  const soldItemsRows = useMemo(() => {
    const rows: {
      id: string;
      createdAt: string;
      publicCode: string;
      origin: OrderOrigin;
      pdvCode: string;
      productName: string;
      addonsText: string;
      categoryName: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      unitCost: number;
      profit: number;
    }[] = [];

    for (const o of filteredOrders) {
      for (const it of o.items) {
        const unitCost = Number(it.unit_cost ?? 0);
        const profit = Number((it.total_price - unitCost * it.quantity).toFixed(2));
        rows.push({
          id: it.id,
          createdAt: o.created_at,
          publicCode: o.public_code,
          origin: o.origin,
          pdvCode: it.pdv_code || "—",
          productName: it.product_name,
          addonsText:
            it.addons_json.length > 0
              ? it.addons_json.map((a) => a.item_name).join(", ")
              : "—",
          categoryName: it.category_name || "Geral",
          quantity: it.quantity,
          unitPrice: it.unit_price,
          totalPrice: it.total_price,
          unitCost,
          profit,
        });
      }
    }
    return rows;
  }, [filteredOrders]);

  // Report 4: Histórico de Caixa
  const filteredRegisters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.cashRegisters.filter((reg) => {
      if (!q) return true;
      return (
        String(reg.code).includes(q) ||
        reg.opened_by_name.toLowerCase().includes(q) ||
        (reg.closed_by_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [snapshot.cashRegisters, searchQuery]);

  // Report 5: Resumo Financeiro por Dia / Mês
  const financialRows = useMemo(() => {
    const bucketMap = new Map<
      string,
      {
        periodKey: string;
        validOrders: number;
        canceledOrders: number;
        subtotal: number;
        deliveryFee: number;
        discount: number;
        grossTotal: number;
        pix: number;
        dinheiro: number;
        cards: number;
        itemCost: number;
        cashOutflows: number;
      }
    >();

    function ensureBucket(periodKey: string) {
      let b = bucketMap.get(periodKey);
      if (!b) {
        b = {
          periodKey,
          validOrders: 0,
          canceledOrders: 0,
          subtotal: 0,
          deliveryFee: 0,
          discount: 0,
          grossTotal: 0,
          pix: 0,
          dinheiro: 0,
          cards: 0,
          itemCost: 0,
          cashOutflows: 0,
        };
        bucketMap.set(periodKey, b);
      }
      return b;
    }

    for (const o of snapshot.orders) {
      if (originFilter !== "all" && o.origin !== originFilter) continue;
      const dateKey = toSpDateKey(o.created_at);
      const periodKey = groupBy === "day" ? dateKey : dateKey.slice(0, 7);
      const b = ensureBucket(periodKey);

      if (!isOrderValid(o.status)) {
        b.canceledOrders += 1;
        continue;
      }

      b.validOrders += 1;
      b.subtotal = Number((b.subtotal + o.subtotal).toFixed(2));
      b.deliveryFee = Number((b.deliveryFee + o.delivery_fee).toFixed(2));
      b.discount = Number((b.discount + o.discount).toFixed(2));
      b.grossTotal = Number((b.grossTotal + o.total).toFixed(2));

      if (o.payment_method === "pix") b.pix = Number((b.pix + o.total).toFixed(2));
      else if (o.payment_method === "dinheiro")
        b.dinheiro = Number((b.dinheiro + o.total).toFixed(2));
      else b.cards = Number((b.cards + o.total).toFixed(2));

      for (const it of o.items) {
        b.itemCost = Number(
          (b.itemCost + (it.unit_cost ?? 0) * it.quantity).toFixed(2)
        );
      }
    }

    if (originFilter === "all") {
      for (const reg of snapshot.cashRegisters) {
        for (const mov of reg.movements) {
          if (mov.type !== "bleed" && mov.type !== "expense") continue;
          const dateKey = toSpDateKey(mov.created_at);
          const periodKey = groupBy === "day" ? dateKey : dateKey.slice(0, 7);
          const b = ensureBucket(periodKey);
          b.cashOutflows = Number((b.cashOutflows + mov.amount).toFixed(2));
        }
      }
    }

    return Array.from(bucketMap.values())
      .map((b) => ({
        ...b,
        label:
          groupBy === "day" ? formatBrDate(b.periodKey) : formatBrMonth(b.periodKey),
        avgTicket: b.validOrders > 0 ? b.grossTotal / b.validOrders : 0,
        estimatedProfit: Number((b.subtotal - b.discount - b.itemCost).toFixed(2)),
      }))
      .sort((a, b) => b.periodKey.localeCompare(a.periodKey));
  }, [snapshot.orders, snapshot.cashRegisters, originFilter, groupBy]);

  // Tab exports builders
  function getActiveCsvData(): { headers: string[]; rows: (string | number)[][] } {
    switch (activeTab) {
      case "best_sellers":
        return {
          headers: [
            "Ranking",
            "Cod PDV",
            "Produto",
            "Categoria",
            "Qtd Vendida",
            "Qtd Pedidos",
            "Preco Medio (R$)",
            "Receita Total (R$)",
            "Custo Estimado (R$)",
            "Lucro Bruto (R$)",
            "Margem (%)",
          ],
          rows: bestSellersRows.map((r, i) => [
            i + 1,
            r.pdvCode,
            r.productName,
            r.categoryName,
            r.quantity,
            r.ordersCount,
            r.avgPrice.toFixed(2),
            r.revenue.toFixed(2),
            r.cost.toFixed(2),
            r.profit.toFixed(2),
            r.margin.toFixed(1),
          ]),
        };
      case "orders_history":
        return {
          headers: [
            "Codigo",
            "Data/Hora",
            "Origem",
            "Modalidade",
            "Cliente",
            "Telefone",
            "Pagamento",
            "Subtotal (R$)",
            "Entrega (R$)",
            "Desconto (R$)",
            "Total (R$)",
            "Status",
            "Operador",
          ],
          rows: filteredOrders.map((o) => [
            o.public_code,
            formatDateTimeBr(o.created_at),
            ORIGIN_LABELS[o.origin],
            o.fulfillment_type,
            o.customer_name || "Balcão",
            o.customer_phone || "—",
            PAYMENT_LABELS[o.payment_method],
            o.subtotal.toFixed(2),
            o.delivery_fee.toFixed(2),
            o.discount.toFixed(2),
            o.total.toFixed(2),
            STATUS_LABELS[o.status],
            o.created_by_name || "—",
          ]),
        };
      case "items_history":
        return {
          headers: [
            "Data/Hora",
            "Pedido",
            "Origem",
            "Cod PDV",
            "Produto",
            "Complementos",
            "Categoria",
            "Qtd",
            "Unitario (R$)",
            "Total Item (R$)",
            "Custo Unit (R$)",
            "Lucro Item (R$)",
          ],
          rows: soldItemsRows.map((it) => [
            formatDateTimeBr(it.createdAt),
            it.publicCode,
            ORIGIN_LABELS[it.origin],
            it.pdvCode,
            it.productName,
            it.addonsText,
            it.categoryName,
            it.quantity,
            it.unitPrice.toFixed(2),
            it.totalPrice.toFixed(2),
            it.unitCost.toFixed(2),
            it.profit.toFixed(2),
          ]),
        };
      case "cash_history":
        return {
          headers: [
            "Caixa",
            "Abertura",
            "Fechamento",
            "Operador Abertura",
            "Saldo Inicial (R$)",
            "Vendas (R$)",
            "Suprimentos (R$)",
            "Sangrias/Despesas (R$)",
            "Esperado Gaveta (R$)",
            "Conferido (R$)",
            "Diferenca (R$)",
            "Status",
          ],
          rows: filteredRegisters.map((reg) => {
            const diff =
              reg.reported_balance !== null && reg.expected_balance !== null
                ? reg.reported_balance - reg.expected_balance
                : null;
            return [
              `#${reg.code}`,
              formatDateTimeBr(reg.opened_at),
              reg.closed_at ? formatDateTimeBr(reg.closed_at) : "Aberto",
              reg.opened_by_name,
              reg.summary.opening_balance.toFixed(2),
              reg.summary.total_sales.toFixed(2),
              reg.summary.total_supplies.toFixed(2),
              reg.summary.total_outflows.toFixed(2),
              reg.summary.expected_cash_balance.toFixed(2),
              reg.reported_balance !== null ? reg.reported_balance.toFixed(2) : "—",
              diff !== null ? diff.toFixed(2) : "—",
              reg.status === "open" ? "Aberto" : "Fechado",
            ];
          }),
        };
      case "financial_summary":
        return {
          headers: [
            groupBy === "day" ? "Dia" : "Mes",
            "Pedidos Validos",
            "Cancelados",
            "Subtotal (R$)",
            "Entregas (R$)",
            "Descontos (R$)",
            "Faturamento Bruto (R$)",
            "Ticket Medio (R$)",
            "Pix (R$)",
            "Dinheiro (R$)",
            "Cartoes (R$)",
            "Saidas Caixa (R$)",
            "Lucro Estimado (R$)",
          ],
          rows: financialRows.map((f) => [
            f.label,
            f.validOrders,
            f.canceledOrders,
            f.subtotal.toFixed(2),
            f.deliveryFee.toFixed(2),
            f.discount.toFixed(2),
            f.grossTotal.toFixed(2),
            f.avgTicket.toFixed(2),
            f.pix.toFixed(2),
            f.dinheiro.toFixed(2),
            f.cards.toFixed(2),
            f.cashOutflows.toFixed(2),
            f.estimatedProfit.toFixed(2),
          ]),
        };
    }
  }

  function handleExportCsv() {
    const { headers, rows } = getActiveCsvData();
    const csvLines = [
      headers.map(escapeCsvCell).join(";"),
      ...rows.map((row) => row.map(escapeCsvCell).join(";")),
    ];
    const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `familia-do-pudim-${activeTab}-${snapshot.from}-a-${snapshot.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleExportExcel() {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();

    const sheets: { name: string; data: Record<string, string | number>[] }[] = [
      {
        name: "Mais Vendidos",
        data: bestSellersRows.map((r, i) => ({
          Ranking: i + 1,
          "Cod PDV": r.pdvCode,
          Produto: r.productName,
          Categoria: r.categoryName,
          "Qtd Vendida": r.quantity,
          "Qtd Pedidos": r.ordersCount,
          "Preco Medio": Number(r.avgPrice.toFixed(2)),
          "Receita Total": r.revenue,
          "Custo Estimado": r.cost,
          "Lucro Bruto": r.profit,
          "Margem (%)": Number(r.margin.toFixed(1)),
        })),
      },
      {
        name: "Historico Pedidos",
        data: filteredOrders.map((o) => ({
          Codigo: o.public_code,
          "Data/Hora": formatDateTimeBr(o.created_at),
          Origem: ORIGIN_LABELS[o.origin],
          Cliente: o.customer_name || "Balcao",
          Pagamento: PAYMENT_LABELS[o.payment_method],
          Subtotal: o.subtotal,
          Entrega: o.delivery_fee,
          Desconto: o.discount,
          Total: o.total,
          Status: STATUS_LABELS[o.status],
          Operador: o.created_by_name || "-",
        })),
      },
      {
        name: "Itens Vendidos",
        data: soldItemsRows.map((it) => ({
          "Data/Hora": formatDateTimeBr(it.createdAt),
          Pedido: it.publicCode,
          "Cod PDV": it.pdvCode,
          Produto: it.productName,
          Complementos: it.addonsText,
          Categoria: it.categoryName,
          Quantidade: it.quantity,
          "Unitario R$": it.unitPrice,
          "Total Item R$": it.totalPrice,
          "Custo Unit R$": it.unitCost,
          "Lucro Item R$": it.profit,
        })),
      },
      {
        name: "Historico Caixa",
        data: filteredRegisters.map((reg) => ({
          Caixa: `#${reg.code}`,
          Abertura: formatDateTimeBr(reg.opened_at),
          Fechamento: reg.closed_at ? formatDateTimeBr(reg.closed_at) : "Aberto",
          Operador: reg.opened_by_name,
          "Saldo Inicial": reg.summary.opening_balance,
          Vendas: reg.summary.total_sales,
          Suprimentos: reg.summary.total_supplies,
          "Sangrias/Despesas": reg.summary.total_outflows,
          "Esperado Gaveta": reg.summary.expected_cash_balance,
          Conferido: reg.reported_balance ?? 0,
          Status: reg.status === "open" ? "Aberto" : "Fechado",
        })),
      },
      {
        name: "Resumo Financeiro",
        data: financialRows.map((f) => ({
          Periodo: f.label,
          "Pedidos Validos": f.validOrders,
          Cancelados: f.canceledOrders,
          Subtotal: f.subtotal,
          Entregas: f.deliveryFee,
          Descontos: f.discount,
          "Faturamento Bruto": f.grossTotal,
          "Ticket Medio": Number(f.avgTicket.toFixed(2)),
          Pix: f.pix,
          Dinheiro: f.dinheiro,
          Cartoes: f.cards,
          "Saidas Caixa": f.cashOutflows,
          "Lucro Estimado": f.estimatedProfit,
        })),
      },
    ];

    for (const s of sheets) {
      const ws = XLSX.utils.json_to_sheet(
        s.data.length > 0 ? s.data : [{ Info: "Sem registros no período" }]
      );
      XLSX.utils.book_append_sheet(wb, ws, s.name);
    }

    XLSX.writeFile(
      wb,
      `relatorios-familia-do-pudim-${snapshot.from}-a-${snapshot.to}.xlsx`
    );
  }

  const hasReceiptModalOpen = Boolean(printOrder || printRegister);
  const currentTabMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];

  const totalOriginValid = Math.max(
    1,
    validFilteredOrders.reduce((acc, o) => acc + o.total, 0)
  );

  return (
    <>
      <div
        className={`space-y-4 min-w-0 ${
          hasReceiptModalOpen ? "no-print" : "print-a4-report"
        }`}
      >
        {/* Header + Export Actions */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-brand-deep sm:text-3xl">
              Relatórios Gerenciais
            </h1>
            <p className="text-xs text-muted">
              Período de{" "}
              <strong className="text-ink">{formatBrDate(snapshot.from)}</strong>{" "}
              até{" "}
              <strong className="text-ink">{formatBrDate(snapshot.to)}</strong>{" "}
              · Acesso exclusivo Admin (sem controle de estoque)
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-success px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Exportar Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-primary hover:text-primary"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              CSV (Aba Atual)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-brand-deep transition-colors hover:border-primary hover:bg-primary/5"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Imprimir
            </button>
          </div>
        </div>

        {/* Filters & Date Range Card */}
        <section
          aria-label="Filtros do relatório"
          className="no-print space-y-3 rounded-2xl border border-border bg-surface p-3.5 shadow-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Atalhos:
            </span>
            {(
              [
                ["today", "Hoje"],
                ["yesterday", "Ontem"],
                ["7d", "7 dias"],
                ["month", "Este mês"],
                ["30d", "30 dias"],
                ["year", "Este ano"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className="cursor-pointer rounded-full border border-border bg-bg px-3 py-1 text-xs font-medium text-ink transition-colors hover:border-primary hover:text-primary"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[150px_150px_auto_170px_170px_minmax(0,1fr)] lg:items-end">
            <div>
              <label
                htmlFor="rep-from"
                className="mb-1 block text-[11px] font-semibold text-muted"
              >
                Data inicial
              </label>
              <input
                id="rep-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-2.5 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="rep-to"
                className="mb-1 block text-[11px] font-semibold text-muted"
              >
                Data final
              </label>
              <input
                id="rep-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-bg px-2.5 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadRange(fromDate, toDate)}
              className="inline-flex h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              Atualizar período
            </button>

            <div>
              <label
                htmlFor="rep-origin"
                className="mb-1 block text-[11px] font-semibold text-muted"
              >
                Canal / Origem
              </label>
              <select
                id="rep-origin"
                value={originFilter}
                onChange={(e) =>
                  setOriginFilter(e.target.value as "all" | OrderOrigin)
                }
                className="w-full rounded-xl border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
              >
                <option value="all">Todas as origens</option>
                <option value="pdv">Balcão PDV</option>
                <option value="catalog">Catálogo Online</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="ifood">iFood</option>
                <option value="99food">99Food</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="rep-status"
                className="mb-1 block text-[11px] font-semibold text-muted"
              >
                Status considerados
              </label>
              <select
                id="rep-status"
                value={statusScope}
                onChange={(e) => setStatusScope(e.target.value as StatusScope)}
                className="w-full rounded-xl border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
              >
                <option value="valid">Vendas válidas</option>
                <option value="finalizado">Somente finalizados</option>
                <option value="all">Todos os status</option>
              </select>
            </div>

            <div className="relative">
              <label htmlFor="rep-search" className="sr-only">
                Buscar por código FAM, produto, cliente ou operador
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="rep-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar código #FAM, produto, cliente..."
                className="w-full rounded-xl border border-border bg-bg py-1.5 pr-3 pl-8 text-xs text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
              {error}
            </p>
          )}
        </section>

        {/* 4 Executive KPI Cards */}
        <section
          aria-label="Indicadores do período"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <p className="text-xs font-semibold text-muted">Faturamento Bruto</p>
            <p className="mt-1 font-mono text-2xl font-bold text-brand-deep">
              {formatBRL(kpis.grossRevenue)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {kpis.orderCount} {kpis.orderCount === 1 ? "pedido" : "pedidos"} no
              filtro atual
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <p className="text-xs font-semibold text-muted">Ticket Médio</p>
            <p className="mt-1 font-mono text-2xl font-bold text-ink">
              {formatBRL(kpis.avgTicket)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {kpis.unitsSold} {kpis.unitsSold === 1 ? "unidade vendida" : "unidades vendidas"}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <p className="text-xs font-semibold text-muted">
              Lucro Bruto Estimado
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-success-ink">
              {formatBRL(kpis.estimatedProfit)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Margem média de{" "}
              <strong className="font-mono text-ink">
                {kpis.marginPct.toFixed(1)}%
              </strong>{" "}
              sobre itens
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <p className="text-xs font-semibold text-muted">
              Mix de Pagamentos
            </p>
            <div className="mt-1.5 space-y-0.5 font-mono text-xs text-ink">
              <div className="flex justify-between">
                <span className="text-muted">Pix</span>
                <span className="font-semibold">{formatBRL(kpis.byPayment.pix)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Dinheiro</span>
                <span className="font-semibold">
                  {formatBRL(kpis.byPayment.dinheiro)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Cartões</span>
                <span className="font-semibold">
                  {formatBRL(kpis.byPayment.credito + kpis.byPayment.debito)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal Accessible Tabs */}
        <div className="no-print flex min-w-0 items-center gap-1.5">
          {tabScroll.hasOverflow && (
            <button
              type="button"
              onClick={() => tabScroll.scrollByDirection("left")}
              disabled={!tabScroll.canScrollLeft}
              aria-label="Ver relatórios anteriores"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-brand-deep transition hover:border-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <div className="relative min-w-0 flex-1">
            {tabScroll.canScrollLeft && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-gradient-to-r from-bg to-transparent"
              />
            )}
            <div
              ref={tabScroll.scrollRef}
              role="tablist"
              aria-label="Tipos de relatório"
              {...tabScroll.pointerHandlers}
              className={`no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5 select-none ${
                tabScroll.isDragging ? "cursor-grabbing" : ""
              }`}
            >
              {TABS.map((t) => {
                const isActive = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(t.key)}
                    className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? "border-brand-deep bg-brand-deep text-white shadow-xs"
                        : "border-border bg-surface text-ink hover:border-primary hover:text-brand-deep"
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.label}
                  </button>
                );
              })}
            </div>
            {tabScroll.canScrollRight && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-gradient-to-l from-bg to-transparent"
              />
            )}
          </div>

          {tabScroll.hasOverflow && (
            <button
              type="button"
              onClick={() => tabScroll.scrollByDirection("right")}
              disabled={!tabScroll.canScrollRight}
              aria-label="Ver próximos relatórios"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-brand-deep transition hover:border-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Active Report Panel */}
        <section className="rounded-2xl border border-border bg-surface p-4 shadow-xs min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="font-display text-xl font-bold text-brand-deep">
                {currentTabMeta.label}
              </h2>
              <p className="text-xs text-muted">{currentTabMeta.description}</p>
            </div>

            {activeTab === "financial_summary" && (
              <div className="no-print inline-flex rounded-xl border border-border bg-bg p-0.5">
                <button
                  type="button"
                  onClick={() => setGroupBy("day")}
                  className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    groupBy === "day"
                      ? "bg-primary text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Por Dia
                </button>
                <button
                  type="button"
                  onClick={() => setGroupBy("month")}
                  className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    groupBy === "month"
                      ? "bg-primary text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Por Mês
                </button>
              </div>
            )}
          </div>

          {/* Tab 1: Mais Vendidos */}
          {activeTab === "best_sellers" && (
            <div className="overflow-x-auto">
              {bestSellersRows.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">
                  Nenhuma venda encontrada para o período e filtros selecionados.
                </p>
              ) : (
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-muted">
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Cód. PDV</th>
                      <th className="py-2 pr-3">Produto</th>
                      <th className="py-2 pr-3">Categoria</th>
                      <th className="py-2 pr-3 text-right">Qtd. Vendida</th>
                      <th className="py-2 pr-3 text-right">Pedidos</th>
                      <th className="py-2 pr-3 text-right">Preço Médio</th>
                      <th className="py-2 pr-3 text-right">Receita Total</th>
                      <th className="py-2 pr-3 text-right">Custo Est.</th>
                      <th className="py-2 pr-3 text-right">Lucro Bruto</th>
                      <th className="py-2 text-right">Margem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {bestSellersRows.map((row, idx) => (
                      <tr key={row.key} className="hover:bg-bg/50">
                        <td className="py-2.5 pr-3 font-mono font-bold text-accent-ink">
                          {idx + 1}º
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-muted">
                          {row.pdvCode}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-ink">
                          {row.productName}
                        </td>
                        <td className="py-2.5 pr-3 text-muted">
                          {row.categoryName}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-brand-deep">
                          {row.quantity}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-muted">
                          {row.ordersCount}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {formatBRL(row.avgPrice)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold text-ink">
                          {formatBRL(row.revenue)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-muted">
                          {formatBRL(row.cost)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold text-success-ink">
                          {formatBRL(row.profit)}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold">
                          {row.margin.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Tab 2: Histórico de Pedidos */}
          {activeTab === "orders_history" && (
            <div className="overflow-x-auto">
              {filteredOrders.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">
                  Nenhum pedido registrado neste período.
                </p>
              ) : (
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-muted">
                      <th className="py-2 pr-3">Código</th>
                      <th className="py-2 pr-3">Data/Hora</th>
                      <th className="py-2 pr-3">Origem</th>
                      <th className="py-2 pr-3">Cliente</th>
                      <th className="py-2 pr-3">Pagamento</th>
                      <th className="py-2 pr-3 text-right">Subtotal</th>
                      <th className="py-2 pr-3 text-right">Entrega</th>
                      <th className="py-2 pr-3 text-right">Desc.</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Operador</th>
                      <th className="no-print py-2 text-right">Cupom</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-bg/50">
                        <td className="py-2.5 pr-3 font-mono font-bold text-brand-deep">
                          {o.public_code}
                        </td>
                        <td className="py-2.5 pr-3 text-muted whitespace-nowrap">
                          {formatDateTimeBr(o.created_at)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-medium text-ink">
                            {ORIGIN_LABELS[o.origin]}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-ink">
                          {o.customer_name || "Balcão"}
                        </td>
                        <td className="py-2.5 pr-3 text-muted">
                          {PAYMENT_LABELS[o.payment_method]}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {formatBRL(o.subtotal)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-muted">
                          {formatBRL(o.delivery_fee)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-muted">
                          {formatBRL(o.discount)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-ink">
                          {formatBRL(o.total)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              o.status === "finalizado" || o.status === "autorizado"
                                ? "bg-[#E8F5E9] text-success-ink"
                                : o.status === "cancelado" || o.status === "recusado"
                                  ? "bg-danger/10 text-danger"
                                  : "bg-[#FEF3C7] text-warning-ink"
                            }`}
                          >
                            {STATUS_LABELS[o.status]}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-muted">
                          {o.created_by_name || "—"}
                        </td>
                        <td className="no-print py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setPrintOrder(o)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1 text-[11px] font-semibold text-brand-deep hover:border-primary"
                            aria-label={`Abrir cupom 80mm de ${o.public_code}`}
                          >
                            <Receipt className="h-3 w-3" aria-hidden="true" />
                            80mm
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Tab 3: Histórico de Itens Vendidos */}
          {activeTab === "items_history" && (
            <div className="overflow-x-auto">
              {soldItemsRows.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">
                  Nenhum item vendido encontrado para este filtro.
                </p>
              ) : (
                <table className="w-full min-w-[880px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-muted">
                      <th className="py-2 pr-3">Data/Hora</th>
                      <th className="py-2 pr-3">Pedido</th>
                      <th className="py-2 pr-3">Cód. PDV</th>
                      <th className="py-2 pr-3">Produto</th>
                      <th className="py-2 pr-3">Complementos</th>
                      <th className="py-2 pr-3">Categoria</th>
                      <th className="py-2 pr-3 text-right">Qtd</th>
                      <th className="py-2 pr-3 text-right">Unitário</th>
                      <th className="py-2 pr-3 text-right">Total Item</th>
                      <th className="py-2 pr-3 text-right">Custo Unit.</th>
                      <th className="py-2 text-right">Lucro Item</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {soldItemsRows.map((it) => (
                      <tr key={it.id} className="hover:bg-bg/50">
                        <td className="py-2 pr-3 text-muted whitespace-nowrap">
                          {formatDateTimeBr(it.createdAt)}
                        </td>
                        <td className="py-2 pr-3 font-mono font-bold text-brand-deep">
                          {it.publicCode}
                        </td>
                        <td className="py-2 pr-3 font-mono text-muted">
                          {it.pdvCode}
                        </td>
                        <td className="py-2 pr-3 font-semibold text-ink">
                          {it.productName}
                        </td>
                        <td className="py-2 pr-3 text-muted">{it.addonsText}</td>
                        <td className="py-2 pr-3 text-muted">{it.categoryName}</td>
                        <td className="py-2 pr-3 text-right font-mono font-bold">
                          {it.quantity}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {formatBRL(it.unitPrice)}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-semibold text-ink">
                          {formatBRL(it.totalPrice)}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono text-muted">
                          {formatBRL(it.unitCost)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-success-ink">
                          {formatBRL(it.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Tab 4: Histórico de Caixa */}
          {activeTab === "cash_history" && (
            <div className="overflow-x-auto">
              {filteredRegisters.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">
                  Nenhuma sessão de caixa aberta neste período.
                </p>
              ) : (
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-muted">
                      <th className="py-2 pr-3">Caixa</th>
                      <th className="py-2 pr-3">Abertura</th>
                      <th className="py-2 pr-3">Fechamento</th>
                      <th className="py-2 pr-3">Operador</th>
                      <th className="py-2 pr-3 text-right">Inicial</th>
                      <th className="py-2 pr-3 text-right">Vendas</th>
                      <th className="py-2 pr-3 text-right">Suprim.</th>
                      <th className="py-2 pr-3 text-right">Saídas</th>
                      <th className="py-2 pr-3 text-right">Esperado</th>
                      <th className="py-2 pr-3 text-right">Conferido</th>
                      <th className="py-2 pr-3 text-right">Diferença</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="no-print py-2 text-right">Resumo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {filteredRegisters.map((reg) => {
                      const diff =
                        reg.reported_balance !== null &&
                        reg.expected_balance !== null
                          ? Number(
                              (reg.reported_balance - reg.expected_balance).toFixed(2)
                            )
                          : null;
                      return (
                        <tr key={reg.id} className="hover:bg-bg/50">
                          <td className="py-2.5 pr-3 font-mono font-bold text-brand-deep">
                            #{reg.code}
                          </td>
                          <td className="py-2.5 pr-3 text-muted whitespace-nowrap">
                            {formatDateTimeBr(reg.opened_at)}
                          </td>
                          <td className="py-2.5 pr-3 text-muted whitespace-nowrap">
                            {reg.closed_at
                              ? formatDateTimeBr(reg.closed_at)
                              : "Em aberto"}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-ink">
                            {reg.opened_by_name}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {formatBRL(reg.summary.opening_balance)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-ink">
                            {formatBRL(reg.summary.total_sales)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-success-ink">
                            {formatBRL(reg.summary.total_supplies)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-danger">
                            {formatBRL(reg.summary.total_outflows)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold">
                            {formatBRL(reg.summary.expected_cash_balance)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {reg.reported_balance !== null
                              ? formatBRL(reg.reported_balance)
                              : "—"}
                          </td>
                          <td
                            className={`py-2.5 pr-3 text-right font-mono font-semibold ${
                              diff === null
                                ? "text-muted"
                                : diff === 0
                                  ? "text-success-ink"
                                  : diff < 0
                                    ? "text-danger"
                                    : "text-accent-ink"
                            }`}
                          >
                            {diff === null
                              ? "—"
                              : diff > 0
                                ? `+${formatBRL(diff)}`
                                : formatBRL(diff)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                reg.status === "open"
                                  ? "bg-[#E8F5E9] text-success-ink"
                                  : "bg-bg text-muted"
                              }`}
                            >
                              {reg.status === "open" ? "Aberto" : "Fechado"}
                            </span>
                          </td>
                          <td className="no-print py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setPrintRegister(reg)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1 text-[11px] font-semibold text-brand-deep hover:border-primary"
                            >
                              <Vault className="h-3 w-3" aria-hidden="true" />
                              80mm
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Tab 5: Resumo Financeiro por Dia / Mês */}
          {activeTab === "financial_summary" && (
            <div className="space-y-5">
              {/* Origin Breakdown Visual Bars */}
              <div className="grid gap-3 rounded-xl border border-border bg-bg/60 p-3.5 sm:grid-cols-5">
                {(Object.keys(ORIGIN_LABELS) as OrderOrigin[]).map((orig) => {
                  const val = validFilteredOrders
                    .filter((o) => o.origin === orig)
                    .reduce((s, o) => s + o.total, 0);
                  const pct = Math.min(100, Math.round((val / totalOriginValid) * 100));
                  return (
                    <div key={orig} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-ink">
                          {ORIGIN_LABELS[orig]}
                        </span>
                        <span className="font-mono text-muted">{pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="font-mono text-xs font-bold text-brand-deep">
                        {formatBRL(val)}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-x-auto">
                {financialRows.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted">
                    Sem movimentação financeira para consolidar neste período.
                  </p>
                ) : (
                  <table className="w-full min-w-[940px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] uppercase text-muted">
                        <th className="py-2 pr-3">
                          {groupBy === "day" ? "Dia" : "Mês"}
                        </th>
                        <th className="py-2 pr-3 text-right">Válidos</th>
                        <th className="py-2 pr-3 text-right">Cancel.</th>
                        <th className="py-2 pr-3 text-right">Subtotal</th>
                        <th className="py-2 pr-3 text-right">Entregas</th>
                        <th className="py-2 pr-3 text-right">Descontos</th>
                        <th className="py-2 pr-3 text-right">Faturamento</th>
                        <th className="py-2 pr-3 text-right">Ticket Méd.</th>
                        <th className="py-2 pr-3 text-right">Pix</th>
                        <th className="py-2 pr-3 text-right">Dinheiro</th>
                        <th className="py-2 pr-3 text-right">Cartões</th>
                        <th className="py-2 pr-3 text-right">Saídas Caixa</th>
                        <th className="py-2 text-right">Lucro Est.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {financialRows.map((row) => (
                        <tr key={row.periodKey} className="hover:bg-bg/50">
                          <td className="py-2.5 pr-3 font-mono font-bold text-brand-deep">
                            {row.label}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold">
                            {row.validOrders}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-muted">
                            {row.canceledOrders}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {formatBRL(row.subtotal)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-muted">
                            {formatBRL(row.deliveryFee)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-muted">
                            {formatBRL(row.discount)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold text-ink">
                            {formatBRL(row.grossTotal)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {formatBRL(row.avgTicket)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {formatBRL(row.pix)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {formatBRL(row.dinheiro)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono">
                            {formatBRL(row.cards)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-danger">
                            {formatBRL(row.cashOutflows)}
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-success-ink">
                            <span className="inline-flex items-center gap-1">
                              <TrendingUp className="h-3 w-3" aria-hidden="true" />
                              {formatBRL(row.estimatedProfit)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {printOrder && (
        <OrderReceiptModal
          order={printOrder}
          store={snapshot.store}
          onClose={() => setPrintOrder(null)}
        />
      )}

      {printRegister && (
        <CashRegisterReceiptModal
          register={printRegister}
          store={snapshot.store}
          onClose={() => setPrintRegister(null)}
        />
      )}
    </>
  );
}
