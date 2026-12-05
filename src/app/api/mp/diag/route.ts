import { NextResponse } from "next/server";

export const preferredRegion = "hkg1";
export const runtime = "nodejs";

/**
 * Lightweight beacon for mini-program client diagnostics.
 * Uses GET so it still works when POST body encoding fails.
 * Query: stage, msg, code, ua (truncated). No secrets.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stage = (searchParams.get("stage") || "unknown").slice(0, 64);
  const msg = (searchParams.get("msg") || "").slice(0, 300);
  const code = (searchParams.get("code") || "").slice(0, 16);
  const extra = (searchParams.get("x") || "").slice(0, 120);
  // Visible in Vercel request logs via query string.
  console.info("[mp-diag]", { stage, msg, code, extra });
  return NextResponse.json(
    { ok: true, stage },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
