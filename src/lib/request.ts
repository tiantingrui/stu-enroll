import { NextResponse } from "next/server";

function allowedOrigins(host: string): Set<string> {
  return new Set([`http://${host}`, `https://${host}`]);
}

/** Reject cross-site state-changing requests; require Origin or Referer. */
export function rejectCrossSite(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = request.headers.get("host");
  if (!host) {
    return NextResponse.json({ error: "来源不被允许" }, { status: 403 });
  }

  const allowed = allowedOrigins(host);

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
      return null;
    } catch {
      return NextResponse.json({ error: "来源不被允许" }, { status: 403 });
    }
  }

  return NextResponse.json({ error: "来源不被允许" }, { status: 403 });
}
