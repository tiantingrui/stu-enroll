import { NextResponse } from "next/server";
import {
  insertEnrollment,
  isSampleDataMode,
  listEnrollments,
  validateEnrollmentInput,
  type Enrollment,
} from "@/lib/enrollments";
import { LIST_PAGE_LIMIT } from "@/lib/access";
import { readMpSessionFromRequest } from "@/lib/mp-auth";
import { clientKeyFromRequest, consumeWriteQuota } from "@/lib/rate-limit";

export const preferredRegion = "hkg1";
export const runtime = "nodejs";


function requireMp(request: Request): NextResponse | null {
  if (!readMpSessionFromRequest(request)) {
    return NextResponse.json({ error: "请先登录小程序" }, { status: 401 });
  }
  return null;
}

/** Compact list rows for the mini program (no created_at). */
function toMpItem(row: Enrollment) {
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

function listEtag(total: number, items: ReturnType<typeof toMpItem>[]): string {
  const head = items[0]?.id ?? 0;
  const tail = items[items.length - 1]?.id ?? 0;
  return `"mp-${total}-${head}-${tail}-${items.length}"`;
}

export async function GET(request: Request) {
  const denied = requireMp(request);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? undefined;
  const offsetRaw = Number(searchParams.get("offset") ?? "0");
  const offset =
    Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.floor(offsetRaw) : 0;
  const { items, total } = await listEnrollments(q, {
    limit: LIST_PAGE_LIMIT,
    offset,
    includeCreatedAt: false,
  });
  const compact = items.map(toMpItem);
  const etag = listEtag(total, compact);
  const inm = request.headers.get("if-none-match");
  if (inm && inm === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    });
  }

  return NextResponse.json(
    {
      items: compact,
      total,
      limit: LIST_PAGE_LIMIT,
      offset,
      sampleData: isSampleDataMode(),
    },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    },
  );
}

export async function POST(request: Request) {
  const denied = requireMp(request);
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
    const text = await request.text();
    if (!text || !text.trim()) {
      return NextResponse.json({ error: "请求体为空" }, { status: 400 });
    }
    try {
      body = JSON.parse(text);
    } catch {
      // Some WeChat bases send application/x-www-form-urlencoded for POST.
      const params = new URLSearchParams(text);
      if ([...params.keys()].length === 0) {
        return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
      }
      const lessonRaw = params.get("lessonCount");
      body = {
        enrollDate: params.get("enrollDate"),
        studentName: params.get("studentName"),
        enrollType: params.get("enrollType"),
        amountYuan: params.get("amountYuan"),
        lessonCount:
          lessonRaw === null || lessonRaw === "" ? null : lessonRaw,
        paymentMethod: params.get("paymentMethod") || null,
        remark: params.get("remark") || "",
      };
    }
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }
  const parsed = validateEnrollmentInput(body);
  if (typeof parsed === "string") {
    return NextResponse.json({ error: parsed }, { status: 400 });
  }
  const item = await insertEnrollment(parsed);
  return NextResponse.json(
    { item: toMpItem(item) },
    {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
