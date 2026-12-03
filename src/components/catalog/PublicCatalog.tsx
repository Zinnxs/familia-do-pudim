"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import Link from "next/link";
import Image from "next/image";
import {
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Clock,
  Instagram,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { CheckoutDrawer } from "./CheckoutDrawer";
import { useCart, type CartAddonChoice } from "@/lib/cart/use-cart";
import { useHorizontalScroll } from "@/lib/use-horizontal-scroll";
import { formatBRL, getStoreOpenStatus } from "@/lib/utils";
import type {
  Category,
  DeliveryNeighborhood,
  Product,
  SchedulingCampaign,
  StoreSettings,
} from "@/types/database";

interface PublicCatalogProps {
  store: StoreSettings;
  categories: Category[];
  products: Product[];
  campaign: SchedulingCampaign | null;
  neighborhoods: DeliveryNeighborhood[];
}

export function PublicCatalog({
  store,
  categories,
  products,
  campaign,
  neighborhoods,
}: PublicCatalogProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyChristmas, setOnlyChristmas] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [modalNotes, setModalNotes] = useState("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const cart = useCart("immediate");

  const openStatus = useMemo(
    () =>
      getStoreOpenStatus(store.opening_hours_json, store.is_open_override),
    [store.opening_hours_json, store.is_open_override]
  );

  const effectiveOnlyChristmas = Boolean(campaign && onlyChristmas);

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return categories
      .filter((c) => c.active)
      .map((category) => {
        const items = products.filter((p) => {
          if (p.category_id !== category.id) return false;
          if (effectiveOnlyChristmas && !p.allow_scheduling) return false;
          if (q) {
            const matchName = p.name.toLowerCase().includes(q);
            const matchDesc = p.description.toLowerCase().includes(q);
            if (!matchName && !matchDesc) return false;
          }
          return true;
        });
        return { category, items };
      })
      .filter((section) => section.items.length > 0);
  }, [categories, products, searchQuery, effectiveOnlyChristmas]);

  const totalItemsShown = useMemo(
    () => visibleSections.reduce((acc, s) => acc + s.items.length, 0),
    [visibleSections]
  );

  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const pillRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const programmaticScrollUntilRef = useRef<number>(0);

  const depsKey = useMemo(
    () => visibleSections.map((s) => `${s.category.slug}:${s.items.length}`).join("|"),
    [visibleSections]
  );

  const categoryScroll = useHorizontalScroll<HTMLElement>({
    depsKey,
    stepRatio: 0.72,
    minStepPx: 220,
  });

  const {
    centerElement: centerCategoryPill,
    lastManualScrollAtRef: categoryLastManualScrollAtRef,
  } = categoryScroll;

  const currentActiveSlug = useMemo(() => {
    if (activeSlug && visibleSections.some((s) => s.category.slug === activeSlug)) {
      return activeSlug;
    }
    return visibleSections[0]?.category.slug ?? null;
  }, [activeSlug, visibleSections]);

  useEffect(() => {
    if (visibleSections.length === 0) return;

    let rafId = 0;
    const syncActiveCategory = () => {
      if (Date.now() < programmaticScrollUntilRef.current) return;

      if (window.scrollY < 120) {
        setActiveSlug(visibleSections[0].category.slug);
        return;
      }

      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 40
      ) {
        setActiveSlug(visibleSections[visibleSections.length - 1].category.slug);
        return;
      }

      let foundSlug = visibleSections[0].category.slug;
      for (const { category } of visibleSections) {
        const sectionEl = document.getElementById(`cat-${category.slug}`);
        if (!sectionEl) continue;
        if (sectionEl.getBoundingClientRect().top <= 170) {
          foundSlug = category.slug;
        }
      }
      setActiveSlug(foundSlug);
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncActiveCategory();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visibleSections]);

  useEffect(() => {
    if (!currentActiveSlug) return;
    if (Date.now() - categoryLastManualScrollAtRef.current <= 1800) {
      return;
    }
    const activePill = pillRefs.current.get(currentActiveSlug) ?? null;
    centerCategoryPill(activePill);
  }, [currentActiveSlug, centerCategoryPill, categoryLastManualScrollAtRef]);

  const handleCategoryClick = useCallback(
    (e: ReactMouseEvent<HTMLAnchorElement>, slug: string) => {
      e.preventDefault();
      programmaticScrollUntilRef.current = Date.now() + 700;
      setActiveSlug(slug);
      centerCategoryPill(pillRefs.current.get(slug) ?? null, true);
      window.history.replaceState(null, "", `#cat-${slug}`);

      const sectionEl = document.getElementById(`cat-${slug}`);
      if (!sectionEl) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      sectionEl.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [centerCategoryPill]
  );

  const handleCategoryKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLAnchorElement>, index: number) => {
      if (visibleSections.length === 0) return;
      let nextIndex: number | null = null;

      if (e.key === "ArrowRight") {
        nextIndex = (index + 1) % visibleSections.length;
      } else if (e.key === "ArrowLeft") {
        nextIndex = (index - 1 + visibleSections.length) % visibleSections.length;
      } else if (e.key === "Home") {
        nextIndex = 0;
      } else if (e.key === "End") {
        nextIndex = visibleSections.length - 1;
      }

      if (nextIndex === null) return;
      e.preventDefault();
      const targetSlug = visibleSections[nextIndex].category.slug;
      const targetEl = pillRefs.current.get(targetSlug) ?? null;
      if (targetEl) {
        targetEl.focus();
        centerCategoryPill(targetEl);
      }
    },
    [visibleSections, centerCategoryPill]
  );

  const whatsappDirectUrl = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(
    "Olá! Vi o cardápio online da Família do Pudim e gostaria de tirar uma dúvida."
  )}`;

  function openProductModal(product: Product) {
    setSelectedProduct(product);
    setModalQty(1);
    setModalNotes("");
    setSelectedAddonIds([]);
  }

  function toggleAddon(itemId: string) {
    setSelectedAddonIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId]
    );
  }

  function computeSelectedAddons(product: Product): CartAddonChoice[] {
    const chosen: CartAddonChoice[] = [];
    for (const grp of product.addon_groups ?? []) {
      for (const it of grp.items) {
        if (selectedAddonIds.includes(it.id)) {
          chosen.push({
            id: it.id,
            groupName: grp.name,
            name: it.name,
            price: it.price,
          });
        }
      }
    }
    return chosen;
  }

  function handleAddToCart() {
    if (!selectedProduct) return;
    const addons = computeSelectedAddons(selectedProduct);
    cart.addItem(selectedProduct, modalQty, addons, modalNotes);
    setSelectedProduct(null);
  }

  const modalUnitTotal = selectedProduct
    ? selectedProduct.sale_price +
      computeSelectedAddons(selectedProduct).reduce((s, a) => s + a.price, 0)
    : 0;

  return (
    <div className="min-h-screen bg-bg pb-24 text-ink">
      {/* Top utility header */}
      <header className="border-b border-border bg-surface/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-white p-0.5 shadow-2xs">
              <Image
                src="/brand/logo-selo-circular-transparente.png"
                alt="Selo Família do Pudim"
                width={42}
                height={42}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <div>
              <p className="font-display text-xl font-bold leading-none text-ink sm:text-2xl">
                {store.store_name}
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-accent-ink">
                Confeitaria Artesanal · Monte Castelo, VR
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={store.instagram_url}
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram Família do Pudim"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:border-primary"
            >
              <Instagram className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{store.instagram_handle}</span>
            </a>
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-primary"
            >
              <MessageCircle className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-deep"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Sacola ({cart.totalCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Artisanal Hero */}
      <section className="border-b border-border bg-gradient-to-b from-[#F4E9DC] to-bg">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-7 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6 sm:py-9">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium">
              <span
                className={`h-2 w-2 rounded-full ${
                  openStatus.isOpen ? "bg-success" : "bg-warning"
                }`}
              />
              <span className="text-ink">{openStatus.label}</span>
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-brand-deep sm:text-4xl">
              Pudins e doces feitos com calma, caramelo e receita de família.
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" />
                Rua São Sebastião, 121 — Monte Castelo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-primary" />
                Pedido mínimo {formatBRL(store.min_order_value)} · Delivery e Retirada
              </span>
            </div>
          </div>

          <div className="hidden sm:block">
            <div className="rounded-2xl border border-accent/40 bg-surface p-4 shadow-sm">
              <Image
                src="/brand/logo-vertical-transparente.png"
                alt="Família do Pudim — Confeitaria Artesanal"
                width={150}
                height={144}
                className="h-32 w-auto object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Christmas Campaign Banner */}
      {campaign && (
        <section className="mx-auto max-w-5xl px-4 pt-5 sm:px-6">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-accent/40 bg-brand-deep px-5 py-4 text-[#F9F2EA] sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/20 text-[#F2D17B]">
                <CalendarHeart className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-lg font-semibold leading-tight text-white">
                  {campaign.name}
                </p>
                <p className="mt-0.5 text-xs text-[#E6D9CB] sm:text-sm">
                  Agendamento aberto 24h mesmo com a loja fechada. Escolha data e turno; a confeitaria confirma sua encomenda pelo WhatsApp.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyChristmas((v) => !v)}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  onlyChristmas
                    ? "border-white bg-white text-brand-deep"
                    : "border-white/25 bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {onlyChristmas ? "Ver todos" : "Filtrar itens"}
              </button>
              <Link
                href="/encomendas"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover sm:text-sm"
              >
                <CalendarHeart className="h-4 w-4" />
                Agendar Encomenda
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Sticky Category Bar + Search */}
      <div className="sticky top-0 z-20 mt-5 border-y border-border bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-4 py-3 sm:px-6">
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:gap-4">
            <div className="relative md:w-64 md:shrink-0 lg:w-72">
              <label htmlFor="catalog-search" className="sr-only">
                Buscar doce ou produto no cardápio
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar pudim, copo, morango..."
                className="h-10 w-full rounded-xl border border-border bg-surface py-2 pr-9 pl-9 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpar busca"
                  title="Limpar busca"
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-black/5 hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {visibleSections.length > 0 && (
              <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                {categoryScroll.hasOverflow && (
                  <button
                    type="button"
                    onClick={() => categoryScroll.scrollByDirection("left")}
                    disabled={!categoryScroll.canScrollLeft}
                    aria-label="Ver categorias anteriores"
                    title="Categorias anteriores"
                    className="inline-flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full border border-border bg-surface text-brand-deep shadow-xs transition-all hover:border-primary hover:bg-primary hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none disabled:hover:border-border disabled:hover:bg-surface disabled:hover:text-muted"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}

                <div className="relative min-w-0 flex-1">
                  {categoryScroll.canScrollLeft && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-bg/95 via-bg/60 to-transparent"
                    />
                  )}
                  <nav
                    ref={categoryScroll.scrollRef}
                    aria-label="Categorias do cardápio"
                    {...categoryScroll.pointerHandlers}
                    className={`no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5 select-none ${
                      categoryScroll.isDragging ? "cursor-grabbing" : ""
                    }`}
                  >
                    {visibleSections.map(({ category, items }, index) => {
                      const isActive = currentActiveSlug === category.slug;
                      return (
                        <a
                          key={category.id}
                          ref={(node) => {
                            if (node) {
                              pillRefs.current.set(category.slug, node);
                            } else {
                              pillRefs.current.delete(category.slug);
                            }
                          }}
                          href={`#cat-${category.slug}`}
                          draggable={false}
                          aria-current={isActive ? "location" : undefined}
                          onClick={(e) => handleCategoryClick(e, category.slug)}
                          onKeyDown={(e) => handleCategoryKeyDown(e, index)}
                          className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                            isActive
                              ? "border-brand-deep bg-brand-deep text-white shadow-xs"
                              : "border-border bg-surface text-ink hover:border-primary hover:bg-primary/5 hover:text-brand-deep"
                          }`}
                        >
                          <span>{category.name}</span>
                          <span
                            className={`font-mono text-[10px] ${
                              isActive ? "text-white/80" : "text-muted"
                            }`}
                          >
                            {items.length}
                          </span>
                        </a>
                      );
                    })}
                  </nav>
                  {categoryScroll.canScrollRight && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-bg/95 via-bg/60 to-transparent"
                    />
                  )}
                </div>

                {categoryScroll.hasOverflow && (
                  <button
                    type="button"
                    onClick={() => categoryScroll.scrollByDirection("right")}
                    disabled={!categoryScroll.canScrollRight}
                    aria-label="Ver próximas categorias"
                    title="Próximas categorias"
                    className="inline-flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full border border-border bg-surface text-brand-deep shadow-xs transition-all hover:border-primary hover:bg-primary hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none disabled:hover:border-border disabled:hover:bg-surface disabled:hover:text-muted"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Open Categories */}
      <main className="mx-auto max-w-5xl px-4 py-7 sm:px-6">
        <div className="mb-5 flex items-center justify-between text-xs text-muted">
          <span>
            Exibindo <strong className="text-ink">{totalItemsShown}</strong>{" "}
            {totalItemsShown === 1 ? "item disponível" : "itens disponíveis"}
            {effectiveOnlyChristmas ? " para encomenda de Natal" : ""}
          </span>
          {effectiveOnlyChristmas && (
            <button
              type="button"
              onClick={() => setOnlyChristmas(false)}
              className="cursor-pointer font-medium text-primary underline underline-offset-2"
            >
              Limpar filtro
            </button>
          )}
        </div>

        {visibleSections.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface p-10 text-center">
            <p className="font-display text-2xl font-semibold text-brand-deep">
              Nenhum doce encontrado
            </p>
            <p className="mt-1 text-sm text-muted">
              Tente outro termo de busca ou remova o filtro de encomendas.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setOnlyChristmas(false);
              }}
              className="mt-4 cursor-pointer rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep"
            >
              Ver todo o cardápio
            </button>
          </div>
        ) : (
          <div className="space-y-10">
            {visibleSections.map(({ category, items }) => (
              <section
                key={category.id}
                id={`cat-${category.slug}`}
                className="scroll-mt-36 md:scroll-mt-24"
              >
                <div className="mb-4 flex items-baseline justify-between border-b border-border pb-2">
                  <h2 className="font-display text-2xl font-bold text-brand-deep">
                    {category.name}
                  </h2>
                  <span className="font-mono text-xs text-muted">
                    {items.length} {items.length === 1 ? "item" : "itens"}
                  </span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  {items.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => openProductModal(product)}
                      className="group flex cursor-pointer items-stretch justify-between gap-4 rounded-2xl border border-border bg-surface p-4 text-left transition-colors hover:border-primary/60"
                    >
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-ink group-hover:text-brand-deep">
                              {product.name}
                            </h3>
                            {campaign && product.allow_scheduling && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-[#7A5D12]">
                                Encomenda Natal
                              </span>
                            )}
                          </div>
                          {product.description && (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted sm:text-sm">
                              {product.description}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="font-mono text-base font-semibold text-brand-deep">
                            {formatBRL(product.sale_price)}
                            {product.unit !== "UN" && (
                              <span className="ml-1 text-xs font-normal text-muted">
                                / {product.unit}
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-semibold text-primary">
                            + Adicionar
                          </span>
                        </div>
                      </div>

                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-bg">
                        {product.image_url ? (
                          <Image
                            src={product.image_url}
                            alt={product.name}
                            fill
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center p-3">
                            <Image
                              src="/brand/logo-selo-circular-transparente.png"
                              alt="Família do Pudim"
                              width={56}
                              height={56}
                              className="h-14 w-14 object-contain opacity-65"
                            />
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-semibold text-ink">
              {store.store_name} · CNPJ {store.cnpj}
            </p>
            <p className="mt-0.5">{store.address}</p>
          </div>
          <div className="flex items-center gap-4">
            <a
              href={store.instagram_url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              Instagram
            </a>
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              {store.phone}
            </a>
            {campaign && (
              <Link href="/encomendas" className="font-medium text-accent-ink hover:underline">
                Encomendas de Natal
              </Link>
            )}
            <Link href="/admin/login" className="font-medium text-ink hover:underline">
              Acesso da Loja
            </Link>
          </div>
        </div>
      </footer>

      {/* Floating Sacola Bar */}
      {cart.totalCount > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-lg px-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex w-full cursor-pointer items-center justify-between rounded-2xl bg-brand-deep px-5 py-3.5 text-white shadow-xl transition-colors hover:bg-primary"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-semibold">
              <ShoppingBag className="h-4 w-4 text-[#F2D17B]" />
              Ver Sacola ({cart.totalCount}{" "}
              {cart.totalCount === 1 ? "item" : "itens"})
            </span>
            <span className="font-mono text-base font-bold">
              {formatBRL(cart.subtotal)}
            </span>
          </button>
        </div>
      )}

      {/* Product Detail + Add to Cart Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-surface p-6 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                {campaign && selectedProduct.allow_scheduling && (
                  <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-[#7A5D12]">
                    Disponível também para Encomenda de Natal
                  </span>
                )}
                <h3 className="font-display text-2xl font-bold text-brand-deep">
                  {selectedProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="cursor-pointer rounded-full border border-border p-1.5 text-muted hover:text-ink"
                aria-label="Fechar detalhes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedProduct.description && (
              <p className="mt-3 text-sm leading-relaxed text-muted">
                {selectedProduct.description}
              </p>
            )}

            {selectedProduct.addon_groups &&
              selectedProduct.addon_groups.length > 0 && (
                <div className="mt-4 space-y-3 rounded-xl border border-border bg-bg/60 p-3.5">
                  {selectedProduct.addon_groups.map((group) => (
                    <div key={group.id}>
                      <p className="text-xs font-semibold text-ink">
                        {group.name}
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {group.items
                          .filter((it) => it.is_active)
                          .map((item) => {
                            const checked = selectedAddonIds.includes(item.id);
                            return (
                              <label
                                key={item.id}
                                className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                              >
                                <span className="flex items-center gap-2 text-ink">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleAddon(item.id)}
                                    className="h-3.5 w-3.5 accent-primary"
                                  />
                                  {item.name}
                                </span>
                                <span className="font-mono font-semibold text-brand-deep">
                                  + {formatBRL(item.price)}
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

            <div className="mt-4">
              <label className="block text-xs font-semibold text-ink">
                Alguma observação? (opcional)
              </label>
              <input
                type="text"
                value={modalNotes}
                onChange={(e) => setModalNotes(e.target.value)}
                placeholder="Ex.: Sem canela, caprichar na calda..."
                className="mt-1 w-full rounded-xl border border-border bg-bg/40 px-3 py-2 text-xs text-ink focus:border-primary focus:bg-surface focus:outline-none"
              />
            </div>

            <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-4">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-bg/50 px-2 py-1">
                <button
                  type="button"
                  onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                  className="cursor-pointer rounded-lg p-1 text-ink hover:bg-surface"
                  aria-label="Diminuir quantidade"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-7 text-center font-mono text-sm font-bold">
                  {modalQty}
                </span>
                <button
                  type="button"
                  onClick={() => setModalQty((q) => Math.min(99, q + 1))}
                  className="cursor-pointer rounded-lg p-1 text-ink hover:bg-surface"
                  aria-label="Aumentar quantidade"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddToCart}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep"
              >
                <ShoppingBag className="h-4 w-4" />
                Adicionar · {formatBRL(modalUnitTotal * modalQty)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Checkout Drawer */}
      <CheckoutDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        store={store}
        isStoreOpen={openStatus.isOpen}
        neighborhoods={neighborhoods}
        items={cart.items}
        subtotal={cart.subtotal}
        onUpdateQuantity={cart.updateQuantity}
        onRemoveItem={cart.removeItem}
        onClearCart={cart.clearCart}
      />
    </div>
  );
}
