type Bucket = {
  failures: number;
  windowStartedAt: number;
  lockedUntil: number;
};

const buckets = new Map<string, Bucket>();

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_LOCK_MS = 15 * 60 * 1000;
const AUTH_MAX_FAILURES = 8;

const WRITE_WINDOW_MS = 60 * 1000;
const WRITE_MAX = 40;

function now(): number {
  return Date.now();
}

function getBucket(key: string): Bucket {
  const existing = buckets.get(key);
  if (existing) return existing;
  const created: Bucket = {
    failures: 0,
    windowStartedAt: now(),
    lockedUntil: 0,
  };
  buckets.set(key, created);
  return created;
}

export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return `ip:${first}`;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return `ip:${realIp}`;
  return "ip:unknown";
}

export function getLockStatus(key: string): {
  locked: boolean;
  retryAfterSec: number;
} {
  const bucket = getBucket(key);
  const t = now();
  if (bucket.lockedUntil > t) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - t) / 1000)),
    };
  }
  if (t - bucket.windowStartedAt > AUTH_WINDOW_MS) {
    bucket.failures = 0;
    bucket.windowStartedAt = t;
    bucket.lockedUntil = 0;
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordFailure(key: string): {
  locked: boolean;
  retryAfterSec: number;
} {
  const bucket = getBucket(key);
  const t = now();
  if (bucket.lockedUntil > t) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - t) / 1000)),
    };
  }
  if (t - bucket.windowStartedAt > AUTH_WINDOW_MS) {
    bucket.failures = 0;
    bucket.windowStartedAt = t;
  }
  bucket.failures += 1;
  if (bucket.failures >= AUTH_MAX_FAILURES) {
    bucket.lockedUntil = t + AUTH_LOCK_MS;
    bucket.failures = 0;
    bucket.windowStartedAt = t;
    return {
      locked: true,
      retryAfterSec: Math.ceil(AUTH_LOCK_MS / 1000),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function clearFailures(key: string): void {
  buckets.delete(key);
}

/** Soft per-IP write throttle for enrollment creates. */
export function consumeWriteQuota(key: string): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const bucket = getBucket(`write:${key}`);
  const t = now();
  if (t - bucket.windowStartedAt > WRITE_WINDOW_MS) {
    bucket.failures = 0;
    bucket.windowStartedAt = t;
  }
  if (bucket.failures >= WRITE_MAX) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((bucket.windowStartedAt + WRITE_WINDOW_MS - t) / 1000),
    );
    return { allowed: false, retryAfterSec };
  }
  bucket.failures += 1;
  return { allowed: true, retryAfterSec: 0 };
}
