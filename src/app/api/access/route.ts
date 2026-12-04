import { NextResponse } from "next/server";
import {
  accessCookieOptions,
  getShareToken,
  hasLinkAccess,
  isSampleDataMode,
  isShareTokenConfigured,
  isShareTokenRequired,
  makeAccessToken,
  tokensMatch,
} from "@/lib/access";
import {
  clearFailures,
  clientKeyFromRequest,
  getLockStatus,
  recordFailure,
} from "@/lib/rate-limit";
import { rejectCrossSite } from "@/lib/request";

export async function GET() {
  const ok = await hasLinkAccess();
  return NextResponse.json({
    ok,
    configured: isShareTokenConfigured() || !isShareTokenRequired(),
    required: isShareTokenRequired(),
    sampleData: isSampleDataMode(),
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  if (!isShareTokenRequired()) {
    return NextResponse.json({ ok: true, sampleData: true });
  }

  if (!isShareTokenConfigured()) {
    return NextResponse.json(
      { error: "未配置分享链接密钥。请设置 SHARE_TOKEN（至少 24 位随机串）" },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const token = String((body as { token?: unknown })?.token ?? "");
  const expected = getShareToken()!;
  if (!tokensMatch(token, expected)) {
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
    return NextResponse.json({ error: "链接无效" }, { status: 401 });
  }

  clearFailures(key);
  const session = makeAccessToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(accessCookieOptions(session));
  return res;
}
