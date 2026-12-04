"use client";

import { useEffect, useState } from "react";
import { EnrollmentForm } from "./EnrollmentForm";
import { EnrollmentHistory } from "./EnrollmentHistory";

type Tab = "form" | "history";

export function AppShell() {
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [sampleData, setSampleData] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("form");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function unlockWithToken(token: string): Promise<boolean> {
      const res = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!cancelled) setError(data.error || "需要有效访问密钥");
        return false;
      }
      return true;
    }

    async function boot() {
      try {
        const params = new URLSearchParams(window.location.search);
        const linkToken =
          params.get("t")?.trim() ||
          params.get("access_token")?.trim() ||
          "";

        if (linkToken) {
          const unlocked = await unlockWithToken(linkToken);
          if (unlocked) {
            params.delete("t");
            params.delete("access_token");
            const next = `${window.location.pathname}${
              params.toString() ? `?${params}` : ""
            }${window.location.hash}`;
            window.history.replaceState({}, "", next);
          }
        }

        const res = await fetch("/api/access");
        const data = await res.json();
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setSampleData(Boolean(data.sampleData));
        setAllowed(Boolean(data.ok));
        if (!data.ok && !linkToken && data.required) {
          setError("无权访问");
        }
      } catch {
        if (!cancelled) setError("网络异常，请重试");
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <div className="boot">
        <p className="brand-mark">学员报名</p>
        <p className="muted">加载中…</p>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="boot">
        <p className="brand-mark">学员报名</p>
        {!configured ? (
          <p className="error-text">
            未配置访问密钥。请设置 `ACCESS_TOKEN` 或 `SHARE_TOKEN`（至少 24
            位随机串）。
          </p>
        ) : (
          <p className="error-text">{error || "无权访问"}</p>
        )}
      </div>
    );
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <p className="brand-mark">学员报名</p>
          <p className="top-sub">辅导班报名登记 · 手机填写</p>
        </div>
        {sampleData ? <span className="sample-badge">示例数据</span> : null}
      </header>

      <nav className="tabs" aria-label="页面切换">
        <button
          type="button"
          className={tab === "form" ? "tab active" : "tab"}
          onClick={() => setTab("form")}
        >
          报名
        </button>
        <button
          type="button"
          className={tab === "history" ? "tab active" : "tab"}
          onClick={() => setTab("history")}
        >
          记录
        </button>
      </nav>

      <main className="main">
        {tab === "form" ? (
          <EnrollmentForm
            onSaved={() => {
              setRefreshKey((k) => k + 1);
              setTab("history");
            }}
          />
        ) : (
          <EnrollmentHistory refreshKey={refreshKey} />
        )}
      </main>
    </div>
  );
}
