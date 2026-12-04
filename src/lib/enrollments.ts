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

const SEED_ROWS: EnrollmentInput[] = [
  {
    enrollDate: "2026-10-25",
    studentName: "章悦航",
    enrollType: "新签",
    amountYuan: 2400,
    lessonCount: 20,
    paymentMethod: "支付宝",
    remark: "",
  },
  {
    enrollDate: "2026-10-31",
    studentName: "范均林",
    enrollType: "新签",
    amountYuan: 3150,
    lessonCount: 10,
    paymentMethod: "支付宝",
    remark: "续费价格2700元/20次课",
  },
  {
    enrollDate: "2026-11-08",
    studentName: "刘霁轩",
    enrollType: "新签",
    amountYuan: 3135,
    lessonCount: 33,
    paymentMethod: "微信",
    remark: "每次课1小时，赠送1次课",
  },
  {
    enrollDate: "2026-11-14",
    studentName: "周霁川",
    enrollType: "续费",
    amountYuan: 3135,
    lessonCount: 22,
    paymentMethod: "微信",
    remark: "英语联报9折，赠送2次课",
  },
  {
    enrollDate: "2026-11-14",
    studentName: "杨璐汐",
    enrollType: "新签",
    amountYuan: 5700,
    lessonCount: 44,
    paymentMethod: "支付宝",
    remark: "3000元/20次课，赠送2次课，5700元/40次课加赠送2次课",
  },
  {
    enrollDate: "2026-11-29",
    studentName: "郑少晚",
    enrollType: "续费",
    amountYuan: 2970,
    lessonCount: null,
    paymentMethod: null,
    remark: "",
  },
];

let seeded = false;

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  const rows = await sql<{ count: string }>(
    "select count(*)::text as count from enrollments",
  );
  const count = Number(rows[0]?.count ?? 0);
  if (count === 0) {
    for (const row of SEED_ROWS) {
      await insertEnrollment(row);
    }
  }
  seeded = true;
}

function formatDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  const s = String(value ?? "");
  return s.slice(0, 10);
}

function mapRow(row: Record<string, unknown>): Enrollment {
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
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at ?? ""),
  };
}

export async function listEnrollments(query?: string): Promise<Enrollment[]> {
  await ensureSeeded();
  const q = query?.trim();
  if (q) {
    const like = `%${q}%`;
    const rows = await sql<Record<string, unknown>>(
      `select * from enrollments
       where student_name ilike $1
          or coalesce(remark, '') ilike $1
          or enroll_type ilike $1
          or coalesce(payment_method, '') ilike $1
       order by enroll_date desc, id desc`,
      [like],
    );
    return rows.map(mapRow);
  }
  const rows = await sql<Record<string, unknown>>(
    "select * from enrollments order by enroll_date desc, id desc",
  );
  return rows.map(mapRow);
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
