import { cookies } from "next/headers";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isSampleDataMode } from "@/lib/enrollments";

const COOKIE_NAME = "enrollment_link";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 days
export const MIN_ACCESS_TOKEN_LENGTH = 24;
export const LIST_PAGE_LIMIT = 100;

export { isSampleDataMode };

/** Link secret from env. ACCESS_TOKEN preferred; SHARE_TOKEN accepted as alias. */
export function getAccessTokenSecret(): string | null {
  for (const raw of [process.env.ACCESS_TOKEN, process.env.SHARE_TOKEN]) {
    const fromEnv = raw?.trim();
    if (fromEnv && fromEnv.length >= MIN_ACCESS_TOKEN_LENGTH) return fromEnv;
  }
  return null;
}

/**
 * Require the share-link gate when a token is configured, or whenever this is
 * not local sample mode (DATABASE_URL unset).
 */
export function isAccessTokenRequired(): boolean {
  if (isAccessTokenConfigured()) return true;
  return !isSampleDataMode();
}

export function isAccessTokenConfigured(): boolean {
  return getAccessTokenSecret() !== null;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time compare that does not leak input length. */
export function tokensMatch(input: string, expected: string): boolean {
  try {
    const a = digest(input);
    const b = digest(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function tokenFromRequest(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth) {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m?.[1]?.trim()) return m[1].trim();
  }
  const header = request.headers.get("x-access-token")?.trim();
  if (header) return header;
  try {
    const url = new URL(request.url);
    const q =
      url.searchParams.get("t")?.trim() ||
      url.searchParams.get("access_token")?.trim();
    if (q) return q;
  } catch {
    /* ignore */
  }
  return null;
}

function signingKey(): string {
  const token = getAccessTokenSecret();
  if (!token) throw new Error("ACCESS_TOKEN or SHARE_TOKEN is required");
  return token;
}

function sign(value: string): string {
  return createHmac("sha256", signingKey()).update(value).digest("hex");
}

export function makeSessionToken(): string {
  const payload = `ok:${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token || !getAccessTokenSecret()) return false;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return false;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  try {
    const expected = sign(payload);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function hasLinkAccess(request?: Request): Promise<boolean> {
  if (!isAccessTokenRequired()) return true;
  const expected = getAccessTokenSecret();
  if (!expected) return false;
  if (request) {
    const presented = tokenFromRequest(request);
    if (presented && tokensMatch(presented, expected)) return true;
  }
  const jar = await cookies();
  return verifySessionToken(jar.get(COOKIE_NAME)?.value);
}

export function accessCookieOptions(token: string) {
  return {
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  };
}
