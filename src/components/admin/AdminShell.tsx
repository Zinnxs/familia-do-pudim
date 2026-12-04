"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpenCheck,
  CalendarHeart,
  ClipboardList,
  Download,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingBag,
  Vault,
  X,
} from "lucide-react";
import type { OperatorProfile } from "@/types/database";
import { PushNotificationControl } from "@/components/admin/PushNotificationControl";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AdminShellProps {
  operator: OperatorProfile;
  localDevMode: boolean;
  children: React.ReactNode;
}

const SIDEBAR_STORAGE_KEY = "fam_sidebar_collapsed";

const NAV_ITEMS = [
  {
    href: "/admin/pdv",
    label: "PDV / Caixa Rápido",
    shortLabel: "PDV",
    icon: ShoppingBag,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/pedidos",
    label: "Pedidos & Natal",
    shortLabel: "Pedidos",
    icon: ClipboardList,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/caixa",
    label: "Caixa",
    shortLabel: "Caixa",
    icon: Vault,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/cardapio",
    label: "Cardápio",
    shortLabel: "Cardápio",
    icon: BookOpenCheck,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/campanhas",
    label: "Campanhas Natal",
    shortLabel: "Natal",
    icon: CalendarHeart,
    adminOnly: true,
    ready: true,
  },
  {
    href: "/admin/relatorios",
    label: "Relatórios",
    shortLabel: "Relat.",
    icon: BarChart3,
    adminOnly: true,
    ready: true,
  },
  {
    href: "/admin/configuracoes",
    label: "Configurações",
    shortLabel: "Config",
    icon: Settings,
    adminOnly: true,
    ready: true,
  },
] as const;

export function AdminShell({
  operator,
  localDevMode,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const isPdvViewportRoute =
    pathname === "/admin/pdv" || pathname.startsWith("/admin/pdv/");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // Ignore storage failures
    }
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || operator.role === "admin"
  );

  function renderSidebar(isCompact: boolean) {
    return (
      <div className="flex h-full flex-col justify-between bg-ink text-[#F9F2EA]">
        <div>
          {/* Brand Header + Collapse Toggle */}
          <div
            className={`flex items-center border-b border-white/10 py-3.5 ${
              isCompact ? "justify-center px-2" : "justify-between gap-2 px-4"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg p-0.5">
                <Image
                  src="/brand/logo-selo-circular-transparente.png"
                  alt="Família do Pudim"
                  width={34}
                  height={34}
                  className="h-full w-full object-contain"
                />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold leading-tight text-white">
                    Família do Pudim
                  </p>
                  <p className="text-[11px] text-[#E6D9CB]">
                    Painel PWA · VR
                  </p>
                </div>
              )}
            </div>

            {!isCompact && (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Recolher menu lateral"
                aria-expanded={!collapsed}
                title="Recolher menu lateral"
                className="hidden cursor-pointer rounded-lg p-1.5 text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {isCompact && (
            <div className="hidden justify-center border-b border-white/10 py-2 lg:flex">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Expandir menu lateral"
                aria-expanded={!collapsed}
                title="Expandir menu lateral"
                className="cursor-pointer rounded-lg p-1.5 text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Navigation */}
          <nav
            aria-label="Navegação principal do painel"
            className={`space-y-1 py-3 ${isCompact ? "px-2" : "px-2.5"}`}
          >
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center rounded-xl transition-colors ${
                    isCompact
                      ? "justify-center px-2 py-2.5"
                      : "justify-between px-3 py-2 text-[13px]"
                  } ${
                    active
                      ? "bg-[#E8C97A] font-semibold text-[#1E1410] shadow-sm"
                      : "font-medium text-[#E6D9CB] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCompact && <span>{item.label}</span>}
                  </span>
                  {!isCompact && !item.ready && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                        active
                          ? "bg-ink/15 text-ink"
                          : "bg-white/10 text-[#E6D9CB]"
                      }`}
                    >
                      Breve
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Operator + PWA Install */}
        <div
          className={`space-y-2 border-t border-white/10 ${
            isCompact ? "p-2" : "p-3"
          }`}
        >
          {installPrompt && !isCompact && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E8C97A] px-3 py-2 text-xs font-bold text-[#1E1410] transition-colors hover:bg-[#DFBA5C]"
            >
              <Download className="h-4 w-4" />
              Instalar no Notebook
            </button>
          )}

          <PushNotificationControl variant="sidebar" compact={isCompact} />

          {!isCompact && (
            <Link
              href="/cardapio"
              target="_blank"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-medium text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Catálogo Público
            </Link>
          )}

          <div
            className={`flex items-center rounded-xl bg-white/5 ${
              isCompact ? "justify-center p-1.5" : "justify-between gap-2 px-3 py-2"
            }`}
          >
            {!isCompact && (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {operator.full_name}
                </p>
                <p className="text-[11px] text-[#E6D9CB]">
                  {operator.role === "admin" ? "Admin" : "Operador"}
                  {localDevMode ? " · Local" : ""}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title={`Sair (${operator.full_name})`}
              aria-label={`Sair da conta de ${operator.full_name}`}
              className="cursor-pointer rounded-lg p-1.5 text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-bg text-ink lg:grid ${
        isPdvViewportRoute ? "lg:h-dvh lg:overflow-hidden" : ""
      } ${
        collapsed ? "lg:grid-cols-[68px_minmax(0,1fr)]" : "lg:grid-cols-[224px_minmax(0,1fr)]"
      }`}
    >
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:sticky lg:top-0 lg:block lg:h-dvh">
        {renderSidebar(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="h-full w-72 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebar(false)}
          </div>
          <div className="flex-1 bg-black/40 p-4">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-full bg-surface p-2 text-ink shadow"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex min-w-0 flex-col ${
          isPdvViewportRoute ? "lg:h-dvh lg:overflow-hidden" : ""
        }`}
      >
        {/* Mobile Top Bar */}
        <header className="no-print flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-ink"
          >
            <Menu className="h-4 w-4" />
            Menu
          </button>
          <span className="font-display text-lg font-bold text-brand-deep">
            Família do Pudim
          </span>
          <span className="rounded-full bg-bg px-2.5 py-1 text-[11px] font-medium text-primary">
            {operator.full_name}
          </span>
        </header>

        <main
          className={
            isPdvViewportRoute
              ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-2.5 sm:p-3"
              : "flex-1 min-w-0 px-4 py-4 sm:px-6"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
