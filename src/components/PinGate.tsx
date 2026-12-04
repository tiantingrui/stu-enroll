"use client";

import { FormEvent, useState } from "react";

type Props = {
  pinConfigured: boolean;
  onUnlocked: () => void;
};

export function PinGate({ pinConfigured, onUnlocked }: Props) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "口令不正确");
        return;
      }
      onUnlocked();
    } catch {
      setError("网络异常，请重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pin-shell">
      <div className="pin-panel">
        <p className="brand-mark">学员报名</p>
        <h1 className="pin-title">工作人员入口</h1>
        <p className="pin-sub">输入共享口令后即可登记与查询报名记录</p>
        {!pinConfigured ? (
          <p className="error-text">
            未配置口令或会话密钥。请设置 `STAFF_PIN`（至少 8 位）与 `SESSION_SECRET`（本地用
            `.env.local`，发布用 Secrets）。
          </p>
        ) : (
          <form onSubmit={onSubmit} className="pin-form">
            <label className="field-label" htmlFor="pin">
              口令
            </label>
            <input
              id="pin"
              className="field-input"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="请输入口令"
              required
            />
            {error ? <p className="error-text">{error}</p> : null}
            <button className="primary-btn" type="submit" disabled={loading}>
              {loading ? "验证中…" : "进入"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
