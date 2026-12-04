import { NextResponse } from "next/server";
import {
  getExpectedPin,
  isAuthenticated,
  isUsingDemoPin,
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
    demoPin: isUsingDemoPin(),
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const pin = String((body as { pin?: unknown })?.pin ?? "");
  if (!pinsMatch(pin, getExpectedPin())) {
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
