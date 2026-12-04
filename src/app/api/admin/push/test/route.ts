import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import {
  isWebPushConfigured,
  sendTestPushToSubscription,
} from "@/lib/push/web-push";

export const runtime = "nodejs";

const testPushSchema = z.object({
  subscription: z
    .object({
      endpoint: z.string().url().max(2000),
      keys: z.object({
        p256dh: z.string().min(8).max(512),
        auth: z.string().min(4).max(256),
      }),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const operator = await requireStaff();
    const ip = getClientIp(request);
    enforceRateLimit({
      key: `push:test:${operator.id}:${ip}`,
      limit: 8,
      windowMs: 5 * 60 * 1000,
      message: "Aguarde alguns minutos antes de disparar outro teste de Push.",
    });

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { error: "Chaves VAPID não configuradas no servidor." },
        { status: 503 }
      );
    }

    let parsed: z.infer<typeof testPushSchema> = {};
    try {
      const body = await request.json();
      parsed = testPushSchema.parse(body);
    } catch {
      // Allow empty body to test all active subscriptions
    }

    const result = await sendTestPushToSubscription(parsed.subscription ?? null);
    if (result.sent === 0) {
      return NextResponse.json(
        {
          error:
            "Nenhum aparelho ativo recebeu o teste. Ative o Push neste navegador primeiro.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, sent: result.sent });
  } catch (err) {
    return handleApiError(err);
  }
}
