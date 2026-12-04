import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import {
  deleteOperatorPushSubscription,
  getPublicVapidKey,
  isWebPushConfigured,
  upsertOperatorPushSubscription,
} from "@/lib/push/web-push";

export const runtime = "nodejs";

const endpointSchema = z
  .string()
  .url("Endpoint de notificação inválido.")
  .max(2000)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        parsed.protocol === "https:" ||
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1"
      );
    } catch {
      return false;
    }
  }, "Endpoint Push deve utilizar HTTPS.");

const subscribeSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    p256dh: z.string().min(8).max(512),
    auth: z.string().min(4).max(256),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: endpointSchema,
});

export async function GET() {
  try {
    await requireStaff();
    return NextResponse.json({
      configured: isWebPushConfigured(),
      publicKey: getPublicVapidKey(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const operator = await requireStaff();
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `push:subscribe:${operator.id}:${ip}`,
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: "Chaves VAPID não configuradas no servidor." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = subscribeSchema.parse(body);
    const userAgent = request.headers.get("user-agent") ?? "";

    await upsertOperatorPushSubscription(operator.id, parsed, userAgent);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const operator = await requireStaff();
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `push:unsubscribe:${operator.id}:${ip}`,
      limit: 20,
      windowMs: 5 * 60 * 1000,
    });

    const body = await request.json();
    const parsed = unsubscribeSchema.parse(body);

    await deleteOperatorPushSubscription(parsed.endpoint);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
