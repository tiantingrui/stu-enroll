import { cookies } from "next/headers";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isSampleDataMode } from "@/lib/enrollments";

const COOKIE_NAME = "enrollment_link";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 days
export const MIN_SHARE_TOKEN_LENGTH = 24;
export const LIST_PAGE_LIMIT = 100;

export { isSampleDataMode };

/** Shared link secret from env. Required for production (DATABASE_URL set). */
export function getShareToken(): string | null {
  const fromEnv = process.env.SHARE_TOKEN?.trim();
  if (!fromEnv || fromEnv.length < MIN_SHARE_TOKEN_LENGTH) return null;
  return fromEnv;
}

/** Production must configure SHARE_TOKEN; local sample preview may omit it. */
export function isShareTokenRequired(): boolean {
  return !isSampleDataMode();
}

export function isShareTokenConfigured(): boolean {
  return getShareToken() !== null;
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

function signingKey(): string {
  const token = getShareToken();
  if (!token) throw new Error("SHARE_TOKEN is required");
  return token;
}

function sign(value: string): string {
  return createHmac("sha256", signingKey()).update(value).digest("hex");
}

export function makeAccessToken(): string {
  const payload = `ok:${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAccessToken(token: string | undefined): boolean {
  if (!token || !getShareToken()) return false;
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

export async function hasLinkAccess(): Promise<boolean> {
  if (!isShareTokenRequired()) return true;
  if (!getShareToken()) return false;
  const jar = await cookies();
  return verifyAccessToken(jar.get(COOKIE_NAME)?.value);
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
