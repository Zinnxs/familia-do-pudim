"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, BellOff, Loader2, Send, Smartphone } from "lucide-react";

interface PushNotificationControlProps {
  variant?: "toolbar" | "sidebar";
  compact?: boolean;
}

type PushStatus =
  | "checking"
  | "unsupported"
  | "ios_install_required"
  | "unconfigured"
  | "denied"
  | "inactive"
  | "active";

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

function serializeSubscription(sub: PushSubscription) {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return null;
  }
  return {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  };
}

function isIosNonStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export function PushNotificationControl({
  variant = "toolbar",
  compact = false,
}: PushNotificationControlProps) {
  const [status, setStatus] = useState<PushStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null
  );

  const showFeedback = useCallback((msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 5000);
  }, []);

  const syncPushState = useCallback(async () => {
    if (typeof window === "undefined") return;

    if (isIosNonStandalone()) {
      setStatus("ios_install_required");
      return;
    }

    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setStatus("unsupported");
      return;
    }

    let key = publicKey;
    if (!key) {
      try {
        const res = await fetch("/api/admin/push/subscription", {
          cache: "no-store",
        });
        if (res.ok) {
          const data = (await res.json()) as {
            configured?: boolean;
            publicKey?: string | null;
          };
          key = data.publicKey ?? null;
          setPublicKey(key);
          if (!data.configured || !key) {
            setStatus("unconfigured");
            return;
          }
        }
      } catch {
        // Keep checking local registration
      }
    }

    if (!key) {
      setStatus("unconfigured");
      return;
    }

    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }

    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await reg.update().catch(() => undefined);
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const serialized = serializeSubscription(sub);
        if (serialized) {
          void fetch("/api/admin/push/subscription", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(serialized),
          }).catch(() => undefined);
        }
        setStatus("active");
      } else {
        setStatus("inactive");
      }
    } catch {
      setStatus("unsupported");
    }
  }, [publicKey]);

  useEffect(() => {
    void syncPushState();
  }, [syncPushState]);

  async function handleEnable() {
    if (!publicKey) {
      showFeedback("Push não configurado no servidor.");
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setStatus("denied");
        showFeedback(
          "Permissão bloqueada. Libere notificações nas configurações do navegador."
        );
        return;
      }
      if (permission !== "granted") {
        showFeedback("Permissão de notificação não concedida.");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const serialized = serializeSubscription(sub);
      if (!serialized) {
        throw new Error("Assinatura Push incompleta.");
      }

      const res = await fetch("/api/admin/push/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(serialized),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        showFeedback(errJson.error ?? "Falha ao salvar notificação Push.");
        return;
      }

      setStatus("active");
      showFeedback("Push ativado neste aparelho!");
    } catch {
      showFeedback("Não foi possível ativar o Push neste navegador.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/admin/push/subscription", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => undefined);
        await sub.unsubscribe().catch(() => undefined);
      }
      setStatus("inactive");
      showFeedback("Alertas Push desativados neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setTesting(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      const serialized = sub ? serializeSubscription(sub) : null;

      const res = await fetch("/api/admin/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(serialized ? { subscription: serialized } : {}),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        sent?: number;
      };
      if (!res.ok) {
        showFeedback(json.error ?? "Não foi possível enviar teste Push.");
        return;
      }
      showFeedback("Notificação de teste enviada!");
    } finally {
      setTesting(false);
    }
  }

  if (variant === "sidebar") {
    if (compact) {
      return (
        <button
          type="button"
          onClick={() => {
            if (status === "active") void handleDisable();
            else if (status === "inactive") void handleEnable();
          }}
          disabled={
            busy ||
            status === "checking" ||
            status === "unsupported" ||
            status === "unconfigured" ||
            status === "ios_install_required"
          }
          title={
            status === "active"
              ? "Alertas Push ativos (clique para desativar)"
              : status === "denied"
                ? "Push bloqueado no navegador"
                : status === "ios_install_required"
                  ? "No iPhone: adicione à Tela de Início para ativar Push"
                  : "Ativar alertas Push de novos pedidos"
          }
          aria-label="Alertas Push de novos pedidos"
          className={`flex w-full cursor-pointer items-center justify-center rounded-xl p-2 transition-colors ${
            status === "active"
              ? "bg-[#E8F5E9]/15 text-[#A5D6A7]"
              : "border border-white/15 text-[#E6D9CB] hover:bg-white/10 hover:text-white"
          }`}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : status === "active" ? (
            <BellRing className="h-4 w-4" />
          ) : (
            <BellOff className="h-4 w-4" />
          )}
        </button>
      );
    }

    return (
      <div className="space-y-1">
        {status === "ios_install_required" ? (
          <div className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] leading-snug text-[#E6D9CB]">
            <span className="inline-flex items-center gap-1 font-semibold text-white">
              <Smartphone className="h-3.5 w-3.5 shrink-0" />
              Push no iPhone:
            </span>{" "}
            Compartilhar → Adicionar à Tela de Início.
          </div>
        ) : status === "active" ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDisable}
              disabled={busy}
              className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1E4620] px-2.5 py-1.5 text-xs font-semibold text-[#E8F5E9] transition-colors hover:bg-[#275A2A]"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <BellRing className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">Push Ativo</span>
            </button>
            <button
              type="button"
              onClick={handleTestPush}
              disabled={testing}
              title="Enviar notificação Push de teste"
              className="shrink-0 cursor-pointer rounded-xl border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white"
            >
              {testing ? "..." : "Testar"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleEnable}
            disabled={
              busy ||
              status === "checking" ||
              status === "unsupported" ||
              status === "unconfigured" ||
              status === "denied"
            }
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-medium text-[#E6D9CB] transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            {status === "denied"
              ? "Push bloqueado"
              : status === "unsupported"
                ? "Push indisponível"
                : status === "unconfigured"
                  ? "Push não configurado"
                  : "Ativar Push Pedidos"}
          </button>
        )}
        {feedback && (
          <p className="px-1 text-[11px] leading-tight text-[#E8C97A]">
            {feedback}
          </p>
        )}
      </div>
    );
  }

  // Toolbar variant (used in /admin/pedidos)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "ios_install_required" ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning-ink">
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          iPhone: adicione à Tela de Início para Push
        </span>
      ) : status === "active" ? (
        <>
          <button
            type="button"
            onClick={handleDisable}
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#E8F5E9] px-3.5 py-1.5 text-xs font-semibold text-success-ink transition-colors hover:bg-[#D7EEDB]"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BellRing className="h-3.5 w-3.5" />
            )}
            Push 2º plano ON
          </button>
          <button
            type="button"
            onClick={handleTestPush}
            disabled={testing}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-bg"
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Testar Push
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={handleEnable}
          disabled={
            busy ||
            status === "checking" ||
            status === "unsupported" ||
            status === "unconfigured" ||
            status === "denied"
          }
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <BellOff className="h-3.5 w-3.5 text-muted" />
          )}
          {status === "denied"
            ? "Push bloqueado no navegador"
            : status === "unsupported"
              ? "Push indisponível"
              : status === "unconfigured"
                ? "Push não configurado"
                : status === "checking"
                  ? "Verificando Push..."
                  : "Ativar Push (2º plano)"}
        </button>
      )}
      {feedback && (
        <span
          role="status"
          aria-live="polite"
          className="text-xs font-semibold text-brand-deep"
        >
          {feedback}
        </span>
      )}
    </div>
  );
}
