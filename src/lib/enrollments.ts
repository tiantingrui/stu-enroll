import { sql } from "./db";

export type EnrollType = "新签" | "续费";
export type PaymentMethod = "微信" | "支付宝";

export type Enrollment = {
  id: number;
  enroll_date: string;
  student_name: string;
  enroll_type: EnrollType;
  amount_yuan: string;
  lesson_count: number | null;
  payment_method: PaymentMethod | null;
  remark: string;
  created_at: string;
};

export type EnrollmentInput = {
  enrollDate: string;
  studentName: string;
  enrollType: EnrollType;
  amountYuan: number;
  lessonCount: number | null;
  paymentMethod: PaymentMethod | null;
  remark: string;
};

/** Fictional local-only samples. Never inserted when DATABASE_URL is set. */
const LOCAL_SAMPLE_ROWS: EnrollmentInput[] = [
  {
    enrollDate: "2026-10-25",
    studentName: "示例学员甲",
    enrollType: "新签",
    amountYuan: 2400,
    lessonCount: 20,
    paymentMethod: "支付宝",
    remark: "",
  },
  {
    enrollDate: "2026-10-31",
    studentName: "示例学员乙",
    enrollType: "新签",
    amountYuan: 3150,
    lessonCount: 10,
    paymentMethod: "支付宝",
    remark: "示例备注：续费价格说明",
  },
  {
    enrollDate: "2026-11-08",
    studentName: "示例学员丙",
    enrollType: "新签",
    amountYuan: 3135,
    lessonCount: 33,
    paymentMethod: "微信",
    remark: "示例备注：课时说明",
  },
  {
    enrollDate: "2026-11-14",
    studentName: "示例学员丁",
    enrollType: "续费",
    amountYuan: 3135,
    lessonCount: 22,
    paymentMethod: "微信",
    remark: "示例备注：联报折扣",
  },
];

let seeded = false;

/** Local preview uses in-memory DB when DATABASE_URL is unset. */
export function isSampleDataMode(): boolean {
  return !process.env.DATABASE_URL?.trim();
}

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  seeded = true;
  // Never auto-insert sample rows into a real Postgres deployment.
  if (!isSampleDataMode()) return;
  const rows = await sql<{ count: string }>(
    "select count(*)::text as count from enrollments",
  );
  const count = Number(rows[0]?.count ?? 0);
  if (count === 0) {
    for (const row of LOCAL_SAMPLE_ROWS) {
      await insertEnrollment(row);
    }
  }
}

function formatDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  const s = String(value ?? "");
  return s.slice(0, 10);
}

function mapRow(row: Record<string, unknown>): Enrollment {
  let createdAt = "";
  if (row.created_at instanceof Date) {
    createdAt = row.created_at.toISOString();
  } else if (row.created_at !== undefined && row.created_at !== null) {
    createdAt = String(row.created_at);
  }
  return {
    id: Number(row.id),
    enroll_date: formatDate(row.enroll_date),
    student_name: String(row.student_name ?? ""),
    enroll_type: row.enroll_type as EnrollType,
    amount_yuan: String(row.amount_yuan ?? "0"),
    lesson_count:
      row.lesson_count === null || row.lesson_count === undefined
        ? null
        : Number(row.lesson_count),
    payment_method: (row.payment_method as PaymentMethod | null) ?? null,
    remark: String(row.remark ?? ""),
    created_at: createdAt,
  };
}

export type ListEnrollmentsOptions = {
  limit?: number;
  offset?: number;
  /** When false, skip selecting/mapping created_at (smaller MP payloads). */
  includeCreatedAt?: boolean;
};

export type ListEnrollmentsResult = {
  items: Enrollment[];
  total: number;
};

const LIST_COLUMNS_CORE = `id, enroll_date, student_name, enroll_type, amount_yuan,
  lesson_count, payment_method, remark`;
const LIST_COLUMNS_FULL = `${LIST_COLUMNS_CORE}, created_at`;

/** Escape `%` / `_` / `\` so ILIKE treats the query as literal text. */
function escapeLikeLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/**
 * Paginated list. Filtering and LIMIT/OFFSET run in SQL so we never load the
 * full table into the Node process just to slice a page.
 */
export async function listEnrollments(
  query?: string,
  options: ListEnrollmentsOptions = {},
): Promise<ListEnrollmentsResult> {
  await ensureSeeded();
  const limitRaw = options.limit ?? 100;
  const offsetRaw = options.offset ?? 0;
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.min(Math.floor(limitRaw), 200)
      : 100;
  const offset =
    Number.isFinite(offsetRaw) && offsetRaw > 0 ? Math.floor(offsetRaw) : 0;

  const columns =
    options.includeCreatedAt === false ? LIST_COLUMNS_CORE : LIST_COLUMNS_FULL;
  const q = query?.trim();
  let rows: Record<string, unknown>[];
  if (q) {
    const like = `%${escapeLikeLiteral(q)}%`;
    rows = await sql<Record<string, unknown>>(
      `select ${columns}, count(*) over()::int as _total
       from enrollments
       where student_name ilike $1 escape '\\'
          or coalesce(remark, '') ilike $1 escape '\\'
          or enroll_type ilike $1 escape '\\'
          or coalesce(payment_method, '') ilike $1 escape '\\'
       order by enroll_date desc, id desc
       limit $2 offset $3`,
      [like, limit, offset],
    );
  } else {
    rows = await sql<Record<string, unknown>>(
      `select ${columns}, count(*) over()::int as _total
       from enrollments
       order by enroll_date desc, id desc
       limit $1 offset $2`,
      [limit, offset],
    );
  }

  const total =
    rows.length > 0 ? Number(rows[0]!._total ?? rows.length) : offset > 0 ? -1 : 0;
  // When the page is empty but offset > 0, fetch total with a cheap count.
  let resolvedTotal = total;
  if (resolvedTotal < 0) {
    if (q) {
      const like = `%${escapeLikeLiteral(q)}%`;
      const countRows = await sql<{ count: string }>(
        `select count(*)::text as count from enrollments
         where student_name ilike $1 escape '\\'
            or coalesce(remark, '') ilike $1 escape '\\'
            or enroll_type ilike $1 escape '\\'
            or coalesce(payment_method, '') ilike $1 escape '\\'`,
        [like],
      );
      resolvedTotal = Number(countRows[0]?.count ?? 0);
    } else {
      const countRows = await sql<{ count: string }>(
        "select count(*)::text as count from enrollments",
      );
      resolvedTotal = Number(countRows[0]?.count ?? 0);
    }
  }

  return {
    items: rows.map(mapRow),
    total: resolvedTotal,
  };
}

export async function insertEnrollment(
  input: EnrollmentInput,
): Promise<Enrollment> {
  const rows = await sql<Record<string, unknown>>(
    `insert into enrollments
      (enroll_date, student_name, enroll_type, amount_yuan, lesson_count, payment_method, remark)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning *`,
    [
      input.enrollDate,
      input.studentName,
      input.enrollType,
      input.amountYuan,
      input.lessonCount,
      input.paymentMethod,
      input.remark,
    ],
  );
  return mapRow(rows[0]!);
}

export function validateEnrollmentInput(body: unknown): EnrollmentInput | string {
  if (!body || typeof body !== "object") return "请求格式不正确";
  const b = body as Record<string, unknown>;

  const enrollDate = String(b.enrollDate ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(enrollDate)) return "请填写有效日期";

  const studentName = String(b.studentName ?? "").trim();
  if (!studentName) return "请填写姓名";
  if (studentName.length > 40) return "姓名过长";

  const enrollType = String(b.enrollType ?? "").trim();
  if (enrollType !== "新签" && enrollType !== "续费") return "请选择新签或续费";

  const amountRaw = b.amountYuan;
  const amountYuan = typeof amountRaw === "number" ? amountRaw : Number(amountRaw);
  if (!Number.isFinite(amountYuan) || amountYuan < 0) return "请填写有效报名金额";

  let lessonCount: number | null = null;
  if (b.lessonCount !== null && b.lessonCount !== undefined && b.lessonCount !== "") {
    const n =
      typeof b.lessonCount === "number" ? b.lessonCount : Number(b.lessonCount);
    if (!Number.isInteger(n) || n < 0) return "课次须为非负整数";
    lessonCount = n;
  }

  let paymentMethod: PaymentMethod | null = null;
  const pm = String(b.paymentMethod ?? "").trim();
  if (pm === "微信" || pm === "支付宝") paymentMethod = pm;
  else if (pm !== "") return "支付方式仅支持微信或支付宝";

  const remark = String(b.remark ?? "").trim();
  if (remark.length > 500) return "备注过长";

  return {
    enrollDate,
    studentName,
    enrollType,
    amountYuan,
    lessonCount,
    paymentMethod,
    remark,
  };
}
