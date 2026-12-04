"use client";

import { useCallback, useEffect, useState } from "react";
import { PinGate } from "./PinGate";
import { EnrollmentForm } from "./EnrollmentForm";
import { EnrollmentHistory } from "./EnrollmentHistory";

type Tab = "form" | "history";

export function AppShell() {
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [sampleData, setSampleData] = useState(false);
  const [tab, setTab] = useState<Tab>("form");
  const [refreshKey, setRefreshKey] = useState(0);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth");
      const data = await res.json();
      setAuthenticated(Boolean(data.authenticated));
      setPinConfigured(Boolean(data.pinConfigured));
      setSampleData(Boolean(data.sampleData));
    } catch {
      setAuthenticated(false);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  if (!ready) {
    return (
      <div className="boot">
        <p className="brand-mark">学员报名</p>
        <p className="muted">加载中…</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <PinGate
        pinConfigured={pinConfigured}
        onUnlocked={() => setAuthenticated(true)}
      />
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
