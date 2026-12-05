import { NextResponse } from "next/server";
import {
  getWechatAppId,
  isMpDevLoginAllowed,
  makeMpSessionToken,
  mpSessionCookieOptions,
  readMpSessionFromRequest,
  resolveOpenIdFromWxCode,
} from "@/lib/mp-auth";
import { isSampleDataMode, listEnrollments } from "@/lib/enrollments";
import { LIST_PAGE_LIMIT } from "@/lib/access";

/** Prefer Hong Kong — China phone → US-East often hits wx.request timeout. */
export const preferredRegion = "hkg1";
export const runtime = "nodejs";


function toMpItem(row: {
  id: number;
  enroll_date: string;
  student_name: string;
  enroll_type: string;
  amount_yuan: string;
  lesson_count: number | null;
  payment_method: string | null;
  remark: string;
}) {
  return {
    id: row.id,
    enroll_date: row.enroll_date,
    student_name: row.student_name,
    enroll_type: row.enroll_type,
    amount_yuan: row.amount_yuan,
    lesson_count: row.lesson_count,
    payment_method: row.payment_method,
    remark: row.remark,
  };
}

export async function GET(request: Request) {
  const openid = readMpSessionFromRequest(request);
  return NextResponse.json({
    ok: Boolean(openid),
    wechatConfigured: Boolean(getWechatAppId()),
    devLogin: isMpDevLoginAllowed(),
  });
}

/**
 * Exchange wx.login code for a session. Optional `includeList` returns the
 * first history page in the same response so the mini program avoids a second
 * round trip on cold start.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const record = body as { code?: unknown; includeList?: unknown };
  const code = String(record?.code ?? "");
  const includeList = Boolean(record?.includeList);
  const resolved = await resolveOpenIdFromWxCode(code);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }

  let token: string;
  try {
    token = makeMpSessionToken(resolved.openid);
  } catch {
    return NextResponse.json(
      { error: "无法签发小程序会话（缺少 SHARE_TOKEN 或 MP_SESSION_SECRET）" },
      { status: 503 },
    );
  }

  const payload: Record<string, unknown> = {
    ok: true,
    session: token,
    wechatConfigured: Boolean(getWechatAppId()),
  };

  // Session first — never block login on a slow DB list (phone timeouts).
  if (includeList) {
    try {
      const { items, total } = await listEnrollments(undefined, {
        limit: LIST_PAGE_LIMIT,
        offset: 0,
        includeCreatedAt: false,
      });
      payload.items = items.map(toMpItem);
      payload.total = total;
      payload.limit = LIST_PAGE_LIMIT;
      payload.offset = 0;
      payload.sampleData = isSampleDataMode();
    } catch (err) {
      console.warn("[mp-session] includeList failed", err);
      payload.listError = true;
    }
  }

  const res = NextResponse.json(payload);
  res.cookies.set(mpSessionCookieOptions(token));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
