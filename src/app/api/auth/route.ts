import { NextResponse } from "next/server";
import {
  getStaffPin,
  isAuthenticated,
  isPinConfigured,
  isSampleDataMode,
  makeSessionToken,
  pinsMatch,
  sessionCookieOptions,
  clearSessionCookieOptions,
  MIN_STAFF_PIN_LENGTH,
} from "@/lib/auth";
import { rejectCrossSite } from "@/lib/request";
import {
  clearAuthFailures,
  clientKeyFromRequest,
  getAuthLockStatus,
  recordAuthFailure,
} from "@/lib/rate-limit";

export async function GET() {
  const ok = await isAuthenticated();
  return NextResponse.json({
    authenticated: ok,
    pinConfigured: isPinConfigured(),
    sampleData: isSampleDataMode(),
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const key = clientKeyFromRequest(request);
  const lock = getAuthLockStatus(key);
  if (lock.locked) {
    return NextResponse.json(
      { error: `尝试过多，请 ${lock.retryAfterSec} 秒后再试` },
      {
        status: 429,
        headers: { "Retry-After": String(lock.retryAfterSec) },
      },
    );
  }

  if (!isPinConfigured()) {
    return NextResponse.json(
      {
        error: `未配置口令或会话密钥。请设置 STAFF_PIN（至少 ${MIN_STAFF_PIN_LENGTH} 位）与 SESSION_SECRET`,
      },
      { status: 503 },
    );
  }

  const expected = getStaffPin()!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const pin = String((body as { pin?: unknown })?.pin ?? "");
  if (!pinsMatch(pin, expected)) {
    const after = recordAuthFailure(key);
    if (after.locked) {
      return NextResponse.json(
        { error: `尝试过多，请 ${after.retryAfterSec} 秒后再试` },
        {
          status: 429,
          headers: { "Retry-After": String(after.retryAfterSec) },
        },
      );
    }
    return NextResponse.json({ error: "口令不正确" }, { status: 401 });
  }

  clearAuthFailures(key);
  const token = makeSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookieOptions(token));
  return res;
}

export async function DELETE(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(clearSessionCookieOptions());
  return res;
}
