import { createHash, createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { getAccessTokenSecret } from "@/lib/access";
import { isSampleDataMode } from "@/lib/enrollments";

const MP_COOKIE = "enrollment_mp";
const MP_MAX_AGE = 60 * 60 * 24 * 30;

export function getWechatAppId(): string | null {
  const v = process.env.WECHAT_APP_ID?.trim();
  return v || null;
}

export function getWechatAppSecret(): string | null {
  const v = process.env.WECHAT_APP_SECRET?.trim();
  return v || null;
}

export function isMpDevLoginAllowed(): boolean {
  if (process.env.MP_ALLOW_DEV_LOGIN?.trim() === "1") return true;
  return isSampleDataMode();
}

function mpSigningKey(): string | null {
  const key =
    getAccessTokenSecret() ||
    process.env.MP_SESSION_SECRET?.trim() ||
    getWechatAppSecret();
  if (!key || key.length < 16) return null;
  return key;
}

function sign(value: string, key: string): string {
  return createHmac("sha256", key).update(value).digest("hex");
}

export function makeMpSessionToken(openid: string): string {
  const key = mpSigningKey();
  if (!key) throw new Error("No signing key for mini program session");
  const payload = `mp:${openid}:${Date.now()}`;
  return `${payload}.${sign(payload, key)}`;
}

export function verifyMpSessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const key = mpSigningKey();
  if (!key) return null;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return null;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  try {
    const expected = sign(payload, key);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const parts = payload.split(":");
  if (parts[0] !== "mp" || !parts[1]) return null;
  return parts[1];
}

export function mpSessionCookieOptions(token: string) {
  return {
    name: MP_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "none" as const,
    secure: true,
    path: "/",
    maxAge: MP_MAX_AGE,
  };
}

export function readMpSessionFromRequest(request: Request): string | null {
  const header = request.headers.get("x-mp-session")?.trim();
  if (header) return verifyMpSessionToken(header);
  const cookie = request.headers.get("cookie") || "";
  const m = new RegExp(`(?:^|;\\s*)${MP_COOKIE}=([^;]+)`).exec(cookie);
  if (m?.[1]) return verifyMpSessionToken(decodeURIComponent(m[1]));
  return null;
}

type Code2SessionResult =
  | { ok: true; openid: string }
  | { ok: false; error: string; status: number };

export async function resolveOpenIdFromWxCode(
  code: string,
): Promise<Code2SessionResult> {
  const trimmed = code.trim();
  if (!trimmed) return { ok: false, error: "缺少登录 code", status: 400 };

  const appId = getWechatAppId();
  const secret = getWechatAppSecret();
  if (appId && secret) {
    const url = new URL("https://api.weixin.qq.com/sns/jscode2session");
    url.searchParams.set("appid", appId);
    url.searchParams.set("secret", secret);
    url.searchParams.set("js_code", trimmed);
    url.searchParams.set("grant_type", "authorization_code");
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    const data = (await res.json()) as {
      openid?: string;
      errcode?: number;
      errmsg?: string;
    };
    if (!data.openid) {
      return {
        ok: false,
        error: data.errmsg || `微信登录失败(${data.errcode ?? "unknown"})`,
        status: 401,
      };
    }
    return { ok: true, openid: data.openid };
  }

  if (isMpDevLoginAllowed()) {
    const openid = `dev:${createHash("sha256").update(trimmed || randomUUID()).digest("hex").slice(0, 24)}`;
    return { ok: true, openid };
  }

  return {
    ok: false,
    error: "未配置 WECHAT_APP_ID / WECHAT_APP_SECRET，无法登录小程序",
    status: 503,
  };
}
