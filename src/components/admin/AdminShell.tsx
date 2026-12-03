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
  Settings,
  ShoppingBag,
  Vault,
  X,
} from "lucide-react";
import type { OperatorProfile } from "@/types/database";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AdminShellProps {
  operator: OperatorProfile;
  localDevMode: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  {
    href: "/admin/cardapio",
    label: "Cardápio",
    icon: BookOpenCheck,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/pdv",
    label: "PDV / Caixa Rápido",
    icon: ShoppingBag,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/pedidos",
    label: "Pedidos & Natal",
    icon: ClipboardList,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/caixa",
    label: "Caixa",
    icon: Vault,
    adminOnly: false,
    ready: true,
  },
  {
    href: "/admin/campanhas",
    label: "Campanhas Natal",
    icon: CalendarHeart,
    adminOnly: true,
    ready: true,
  },
  {
    href: "/admin/relatorios",
    label: "Relatórios",
    icon: BarChart3,
    adminOnly: true,
    ready: false,
  },
  {
    href: "/admin/configuracoes",
    label: "Configurações",
    icon: Settings,
    adminOnly: true,
    ready: false,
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
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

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

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-ink text-[#F9F2EA]">
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bg p-1">
            <Image
              src="/brand/logo-selo-circular-transparente.png"
              alt="Família do Pudim"
              width={36}
              height={36}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-bold leading-tight text-white">
              Família do Pudim
            </p>
            <p className="text-[11px] text-[#C9B7A6]">
              Painel PWA · Monte Castelo
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="space-y-1 px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-accent text-white shadow-sm"
                    : "text-[#E6D9CB] hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {!item.ready && (
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-[#C9B7A6]">
                    Em breve
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Operator + PWA Install */}
      <div className="space-y-3 border-t border-white/10 p-4">
        {installPrompt && (
          <button
            type="button"
            onClick={handleInstallPwa}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
          >
            <Download className="h-4 w-4" />
            Instalar no Notebook (PWA)
          </button>
        )}

        <Link
          href="/cardapio"
          target="_blank"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Abrir Catálogo Público
        </Link>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {operator.full_name}
            </p>
            <p className="text-[11px] text-[#C9B7A6]">
              {operator.role === "admin" ? "Administrador" : "Operador"}
              {localDevMode ? " · Local" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Sair"
            className="cursor-pointer rounded-lg p-1.5 text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg text-ink lg:grid lg:grid-cols-[260px_1fr]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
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
            {sidebarContent}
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
      <div className="flex min-w-0 flex-col">
        {/* Mobile Top Bar */}
        <header className="no-print flex items-center justify-between border-b border-border bg-surface px-4 py-3 lg:hidden">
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

        <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
