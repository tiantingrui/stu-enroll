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
} from "@/lib/auth";
import { rejectCrossSite } from "@/lib/request";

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

  const expected = getStaffPin();
  if (!expected) {
    return NextResponse.json(
      { error: "未配置工作人员口令，请设置 STAFF_PIN" },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const pin = String((body as { pin?: unknown })?.pin ?? "");
  if (!pinsMatch(pin, expected)) {
    return NextResponse.json({ error: "口令不正确" }, { status: 401 });
  }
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
