import { NextResponse } from "next/server";
import {
  hasLinkAccess,
  isAccessTokenConfigured,
  isAccessTokenRequired,
  isSampleDataMode,
  LIST_PAGE_LIMIT,
} from "@/lib/access";
import {
  insertEnrollment,
  listEnrollments,
  validateEnrollmentInput,
} from "@/lib/enrollments";
import { clientKeyFromRequest, consumeWriteQuota } from "@/lib/rate-limit";
import { rejectCrossSite } from "@/lib/request";

async function requireAccess(request: Request): Promise<NextResponse | null> {
  if (isAccessTokenRequired() && !isAccessTokenConfigured()) {
    return NextResponse.json(
      {
        error:
          "未配置访问密钥。请设置 ACCESS_TOKEN 或 SHARE_TOKEN（至少 24 位随机串）",
      },
      { status: 503 },
    );
  }
  if (!(await hasLinkAccess(request))) {
    return NextResponse.json({ error: "需要有效访问密钥" }, { status: 401 });
  }
  return null;
}

export async function GET(request: Request) {
  const denied = await requireAccess(request);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? undefined;
  const offsetRaw = Number(searchParams.get("offset") ?? "0");
  const offset =
    Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.floor(offsetRaw) : 0;
  const items = await listEnrollments(q);
  const page = items.slice(offset, offset + LIST_PAGE_LIMIT);
  return NextResponse.json({
    items: page,
    total: items.length,
    limit: LIST_PAGE_LIMIT,
    offset,
    sampleData: isSampleDataMode(),
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;

  const denied = await requireAccess(request);
  if (denied) return denied;

  const write = consumeWriteQuota(clientKeyFromRequest(request));
  if (!write.allowed) {
    return NextResponse.json(
      { error: `操作过于频繁，请 ${write.retryAfterSec} 秒后再试` },
      {
        status: 429,
        headers: { "Retry-After": String(write.retryAfterSec) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const parsed = validateEnrollmentInput(body);
  if (typeof parsed === "string") {
    return NextResponse.json({ error: parsed }, { status: 400 });
  }
  const item = await insertEnrollment(parsed);
  return NextResponse.json({ item }, { status: 201 });
}
