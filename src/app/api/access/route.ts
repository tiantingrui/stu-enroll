import { NextResponse } from "next/server";
import {
  accessCookieOptions,
  getAccessTokenSecret,
  hasLinkAccess,
  isAccessTokenConfigured,
  isAccessTokenRequired,
  isSampleDataMode,
  makeSessionToken,
  tokenFromRequest,
  tokensMatch,
} from "@/lib/access";
import {
  clearFailures,
  clientKeyFromRequest,
  getLockStatus,
  recordFailure,
} from "@/lib/rate-limit";
import { rejectCrossSite } from "@/lib/request";

export async function GET(request: Request) {
  const ok = await hasLinkAccess(request);
  return NextResponse.json({
    ok,
    configured: isAccessTokenConfigured() || !isAccessTokenRequired(),
    required: isAccessTokenRequired(),
    sampleData: isSampleDataMode(),
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  if (!isAccessTokenRequired()) {
    return NextResponse.json({ ok: true, sampleData: true });
  }

  if (!isAccessTokenConfigured()) {
    return NextResponse.json(
      {
        error:
          "未配置访问密钥。请设置 ACCESS_TOKEN 或 SHARE_TOKEN（至少 24 位随机串）",
      },
      { status: 503 },
    );
  }

  const key = clientKeyFromRequest(request);
  const lock = getLockStatus(key);
  if (lock.locked) {
    return NextResponse.json(
      { error: `尝试过多，请 ${lock.retryAfterSec} 秒后再试` },
      {
        status: 429,
        headers: { "Retry-After": String(lock.retryAfterSec) },
      },
    );
  }

  let bodyToken = "";
  try {
    const body = await request.json();
    bodyToken = String((body as { token?: unknown })?.token ?? "");
  } catch {
    bodyToken = "";
  }
  const presented = bodyToken || tokenFromRequest(request) || "";
  const expected = getAccessTokenSecret()!;
  if (!tokensMatch(presented, expected)) {
    const after = recordFailure(key);
    if (after.locked) {
      return NextResponse.json(
        { error: `尝试过多，请 ${after.retryAfterSec} 秒后再试` },
        {
          status: 429,
          headers: { "Retry-After": String(after.retryAfterSec) },
        },
      );
    }
    return NextResponse.json({ error: "需要有效访问密钥" }, { status: 401 });
  }

  clearFailures(key);
  const session = makeSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(accessCookieOptions(session));
  return res;
}
