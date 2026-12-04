import { NextResponse } from "next/server";
import {
  getWechatAppId,
  isMpDevLoginAllowed,
  makeMpSessionToken,
  mpSessionCookieOptions,
  readMpSessionFromRequest,
  resolveOpenIdFromWxCode,
} from "@/lib/mp-auth";

export async function GET(request: Request) {
  const openid = readMpSessionFromRequest(request);
  return NextResponse.json({
    ok: Boolean(openid),
    wechatConfigured: Boolean(getWechatAppId()),
    devLogin: isMpDevLoginAllowed(),
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const code = String((body as { code?: unknown })?.code ?? "");
  const resolved = await resolveOpenIdFromWxCode(code);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }

  try {
    const token = makeMpSessionToken(resolved.openid);
    const res = NextResponse.json({
      ok: true,
      session: token,
      wechatConfigured: Boolean(getWechatAppId()),
    });
    res.cookies.set(mpSessionCookieOptions(token));
    return res;
  } catch {
    return NextResponse.json(
      { error: "无法签发小程序会话（缺少 SHARE_TOKEN 或 MP_SESSION_SECRET）" },
      { status: 503 },
    );
  }
}
