import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import {
  insertEnrollment,
  listEnrollments,
  validateEnrollmentInput,
} from "@/lib/enrollments";
import { rejectCrossSite } from "@/lib/request";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? undefined;
  const items = await listEnrollments(q);
  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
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
