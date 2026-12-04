"use client";

import { FormEvent, useMemo, useState } from "react";
import type { EnrollType, PaymentMethod } from "@/lib/enrollments";

type Props = {
  onSaved: () => void;
};

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function EnrollmentForm({ onSaved }: Props) {
  const [enrollDate, setEnrollDate] = useState(todayLocal);
  const [studentName, setStudentName] = useState("");
  const [enrollType, setEnrollType] = useState<EnrollType>("新签");
  const [amountYuan, setAmountYuan] = useState("");
  const [lessonCount, setLessonCount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("微信");
  const [remark, setRemark] = useState("");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const canSubmit = useMemo(
    () => studentName.trim() && amountYuan.trim() && enrollDate,
    [studentName, amountYuan, enrollDate],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enrollDate,
          studentName: studentName.trim(),
          enrollType,
          amountYuan: Number(amountYuan),
          lessonCount: lessonCount.trim() === "" ? null : Number(lessonCount),
          paymentMethod: paymentMethod || null,
          remark: remark.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "保存失败");
        return;
      }
      setOkMsg(`已保存：${studentName.trim()}`);
      setStudentName("");
      setAmountYuan("");
      setLessonCount("");
      setRemark("");
      setEnrollType("新签");
      setPaymentMethod("微信");
      setEnrollDate(todayLocal());
      onSaved();
    } catch {
      setError("网络异常，请重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="enroll-form" onSubmit={onSubmit}>
      <label className="field-label" htmlFor="enrollDate">
        日期
      </label>
      <input
        id="enrollDate"
        className="field-input"
        type="date"
        value={enrollDate}
        onChange={(e) => setEnrollDate(e.target.value)}
        required
      />

      <label className="field-label" htmlFor="studentName">
        姓名
      </label>
      <input
        id="studentName"
        className="field-input"
        type="text"
        value={studentName}
        onChange={(e) => setStudentName(e.target.value)}
        placeholder="学员姓名"
        autoComplete="name"
        required
      />

      <span className="field-label">新签 / 续费</span>
      <div className="seg" role="group" aria-label="新签或续费">
        {(["新签", "续费"] as EnrollType[]).map((t) => (
          <button
            key={t}
            type="button"
            className={enrollType === t ? "seg-btn active" : "seg-btn"}
            onClick={() => setEnrollType(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="row-2">
        <div>
          <label className="field-label" htmlFor="amountYuan">
            报名金额（元）
          </label>
          <input
            id="amountYuan"
            className="field-input"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={amountYuan}
            onChange={(e) => setAmountYuan(e.target.value)}
            placeholder="如 2400"
            required
          />
        </div>
        <div>
          <label className="field-label" htmlFor="lessonCount">
            课次
          </label>
          <input
            id="lessonCount"
            className="field-input"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={lessonCount}
            onChange={(e) => setLessonCount(e.target.value)}
            placeholder="如 20"
          />
        </div>
      </div>

      <span className="field-label">支付方式</span>
      <div className="seg" role="group" aria-label="支付方式">
        {(["微信", "支付宝"] as PaymentMethod[]).map((p) => (
          <button
            key={p}
            type="button"
            className={paymentMethod === p ? "seg-btn active" : "seg-btn"}
            onClick={() => setPaymentMethod(p)}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          className={paymentMethod === "" ? "seg-btn active" : "seg-btn"}
          onClick={() => setPaymentMethod("")}
        >
          暂不填
        </button>
      </div>

      <label className="field-label" htmlFor="remark">
        备注
      </label>
      <textarea
        id="remark"
        className="field-input field-textarea"
        value={remark}
        onChange={(e) => setRemark(e.target.value)}
        placeholder="折扣、赠课、联报等说明"
        rows={3}
      />

      {error ? <p className="error-text">{error}</p> : null}
      {okMsg ? <p className="ok-text">{okMsg}</p> : null}

      <button
        className="primary-btn"
        type="submit"
        disabled={!canSubmit || loading}
      >
        {loading ? "保存中…" : "保存报名"}
      </button>
    </form>
  );
}
