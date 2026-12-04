export class RateLimitError extends Error {
  status = 429;
  retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message?: string) {
    super(
      message ??
        `Muitas requisições em pouco tempo. Aguarde ${retryAfterSeconds}s e tente novamente.`
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface BucketEntry {
  hits: number[];
  expiresAt: number;
}

const buckets = new Map<string, BucketEntry>();

function pruneBuckets(now: number) {
  if (buckets.size < 250) return;
  for (const [key, entry] of buckets.entries()) {
    if (entry.expiresAt <= now) {
      buckets.delete(key);
    }
  }
}

export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return "unknown";
}

export function enforceRateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
  message?: string;
}): void {
  const now = Date.now();
  pruneBuckets(now);

  const windowStart = now - options.windowMs;
  const existing = buckets.get(options.key);
  const recentHits = existing
    ? existing.hits.filter((ts) => ts > windowStart)
    : [];

  if (recentHits.length >= options.limit) {
    const oldest = recentHits[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - now) / 1000)
    );
    throw new RateLimitError(retryAfterSeconds, options.message);
  }

  recentHits.push(now);
  buckets.set(options.key, {
    hits: recentHits,
    expiresAt: now + options.windowMs,
  });
}
