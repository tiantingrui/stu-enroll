"use client";

import { useDeferredValue, useEffect, useState } from "react";
import type { Enrollment } from "@/lib/enrollments";

type Props = {
  refreshKey: number;
};

function formatDisplayDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${y}年${m}月${d}日`;
}

function formatAmount(amount: string, lessons: number | null): string {
  const n = Number(amount);
  const money = Number.isFinite(n)
    ? `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}元`
    : `${amount}元`;
  if (lessons === null || lessons === undefined) return money;
  return `${money} / ${lessons}次课`;
}

export function EnrollmentHistory({ refreshKey }: Props) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [items, setItems] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (deferredQuery.trim()) params.set("q", deferredQuery.trim());
        const res = await fetch(`/api/enrollments?${params.toString()}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) setError(data.error || "加载失败");
          return;
        }
        if (!cancelled) setItems(data.items ?? []);
      } catch {
        if (!cancelled) setError("网络异常，请重试");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [deferredQuery, refreshKey]);

  return (
    <div className="history">
      <label className="field-label" htmlFor="search">
        搜索
      </label>
      <input
        id="search"
        className="field-input"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="姓名、备注、新签/续费、支付方式"
      />

      {loading ? <p className="muted">加载中…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {!loading && !error && items.length === 0 ? (
        <p className="muted empty">暂无记录</p>
      ) : null}

      <ul className="history-list">
        {items.map((item) => (
          <li key={item.id} className="history-item">
            <div className="history-top">
              <span className="student-name">{item.student_name}</span>
              <span
                className={
                  item.enroll_type === "新签" ? "tag tag-new" : "tag tag-renew"
                }
              >
                {item.enroll_type}
              </span>
            </div>
            <div className="history-meta">
              <span>{formatDisplayDate(item.enroll_date)}</span>
              <span className="dot">·</span>
              <span>{formatAmount(item.amount_yuan, item.lesson_count)}</span>
            </div>
            <div className="history-meta">
              <span>{item.payment_method || "支付方式未填"}</span>
            </div>
            {item.remark ? <p className="remark">{item.remark}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
