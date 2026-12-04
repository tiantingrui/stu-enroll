import { NextResponse } from "next/server";

/** Reject cross-site state-changing requests when Origin/Referer is present and mismatched. */
export function rejectCrossSite(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = request.headers.get("host");
  if (!host) return null;

  const allowed = new Set([
    `http://${host}`,
    `https://${host}`,
  ]);

  if (origin) {
    if (!allowed.has(origin)) {
      return NextResponse.json({ error: "来源不被允许" }, { status: 403 });
    }
    return null;
  }

  if (referer) {
    try {
      const ref = new URL(referer);
      const refOrigin = `${ref.protocol}//${ref.host}`;
      if (!allowed.has(refOrigin)) {
        return NextResponse.json({ error: "来源不被允许" }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "来源不被允许" }, { status: 403 });
    }
  }

  return null;
}
