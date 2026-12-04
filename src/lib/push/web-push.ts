import { sendNotification, setVapidDetails } from "web-push";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatBRL } from "@/lib/utils";
import type { Order } from "@/types/database";

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface StoredStaffSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  userId?: string;
}

interface PushMessagePayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  orderCode?: string;
}

const globalForPush = globalThis as unknown as {
  __famLocalStaffPushSubs?: Map<string, StoredStaffSubscription>;
};

function getLocalSubStore(): Map<string, StoredStaffSubscription> {
  if (!globalForPush.__famLocalStaffPushSubs) {
    globalForPush.__famLocalStaffPushSubs = new Map();
  }
  return globalForPush.__famLocalStaffPushSubs;
}

function getVapidConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:contato@familiadopudim.com.br";
  return { publicKey, privateKey, subject };
}

export function getPublicVapidKey(): string | null {
  const { publicKey } = getVapidConfig();
  return publicKey || null;
}

export function isWebPushConfigured(): boolean {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

function ensureVapidDetails(): boolean {
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) {
    return false;
  }
  setVapidDetails(subject, publicKey, privateKey);
  return true;
}

export async function upsertOperatorPushSubscription(
  operatorId: string,
  sub: PushSubscriptionInput,
  userAgent: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.rpc("upsert_staff_push_subscription", {
      p_endpoint: sub.endpoint,
      p_p256dh: sub.keys.p256dh,
      p_auth: sub.keys.auth,
      p_user_agent: userAgent,
    });
    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  getLocalSubStore().set(sub.endpoint, {
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    userId: operatorId,
  });
}

export async function deleteOperatorPushSubscription(
  endpoint: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.rpc("delete_staff_push_subscription", {
      p_endpoint: endpoint,
    });
    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  getLocalSubStore().delete(endpoint);
}

async function listActiveStaffSubscriptions(): Promise<StoredStaffSubscription[]> {
  if (isSupabaseConfigured()) {
    const dispatchSecret = process.env.PUSH_DISPATCH_SECRET?.trim() ?? "";
    if (!dispatchSecret) {
      return [];
    }
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc(
      "list_active_staff_push_subscriptions",
      {
        p_dispatch_secret: dispatchSecret,
      }
    );
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data
      .filter(
        (row): row is StoredStaffSubscription =>
          Boolean(row?.endpoint && row?.p256dh && row?.auth)
      )
      .map((row) => ({
        endpoint: String(row.endpoint),
        p256dh: String(row.p256dh),
        auth: String(row.auth),
      }));
  }

  return Array.from(getLocalSubStore().values());
}

async function pruneDeadSubscription(endpoint: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const dispatchSecret = process.env.PUSH_DISPATCH_SECRET?.trim() ?? "";
    if (!dispatchSecret) return;
    const supabase = await createServerSupabaseClient();
    await supabase.rpc("prune_dead_staff_push_subscription", {
      p_dispatch_secret: dispatchSecret,
      p_endpoint: endpoint,
    });
    return;
  }

  getLocalSubStore().delete(endpoint);
}

async function dispatchToSubscriptions(
  subscriptions: StoredStaffSubscription[],
  payload: PushMessagePayload
): Promise<number> {
  if (!ensureVapidDetails() || subscriptions.length === 0) {
    return 0;
  }

  const serialized = JSON.stringify(payload);
  let sentCount = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serialized,
          {
            TTL: 3600,
            urgency: "high",
            timeout: 3500,
          }
        );
        sentCount += 1;
      } catch (err) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await pruneDeadSubscription(sub.endpoint).catch(() => undefined);
        }
      }
    })
  );

  return sentCount;
}

export async function sendTestPushToSubscription(
  sub: PushSubscriptionInput | null
): Promise<{ sent: number }> {
  const payload: PushMessagePayload = {
    title: "Alerta Push Ativo · Família do Pudim",
    body: "Tudo pronto! Novos pedidos do catálogo vão tocar neste aparelho.",
    url: "/admin/pedidos",
    tag: "fam-push-test",
  };

  if (sub) {
    const sent = await dispatchToSubscriptions(
      [
        {
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
        },
      ],
      payload
    );
    return { sent };
  }

  const subs = await listActiveStaffSubscriptions();
  const sent = await dispatchToSubscriptions(subs, payload);
  return { sent };
}

export async function notifyStaffNewCatalogOrder(order: Order): Promise<void> {
  try {
    if (!isWebPushConfigured()) return;
    const subs = await listActiveStaffSubscriptions();
    if (subs.length === 0) return;

    const isScheduled = order.fulfillment_type === "scheduled";
    const fulfillmentLabel = isScheduled
      ? `Encomenda ${order.scheduled_for ? order.scheduled_for.slice(0, 10) : ""}`.trim()
      : order.fulfillment_type === "delivery"
        ? "Entrega"
        : "Retirada";

    const itemsPreview = order.items
      .slice(0, 2)
      .map((it) => `${it.quantity}x ${it.product_name}`)
      .join(", ");
    const extraCount = order.items.length > 2 ? ` +${order.items.length - 2}` : "";

    const payload: PushMessagePayload = {
      title: isScheduled
        ? `Nova encomenda ${order.public_code} · ${formatBRL(order.total)}`
        : `Novo pedido ${order.public_code} · ${formatBRL(order.total)}`,
      body: `${order.customer_name} (${fulfillmentLabel})${
        itemsPreview ? ` — ${itemsPreview}${extraCount}` : ""
      }`,
      url: "/admin/pedidos",
      tag: `fam-order-${order.public_code}`,
      orderCode: order.public_code,
    };

    await dispatchToSubscriptions(subs, payload);
  } catch {
    // Never fail customer order creation if Web Push delivery errors out
  }
}
