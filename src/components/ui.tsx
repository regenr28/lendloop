"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/errors";
import { STATUS_LABEL, timeAgo } from "@/lib/labels";
import type { ActivityItem } from "../../convex/lib/activity";

export function PageTitle({ title, intro, action }: { title: string; intro?: string; action?: React.ReactNode }) {
  return (
    <div className="a-title">
      <div>
        <h1 className="p-h">{title}</h1>
        {intro && <p>{intro}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatusPill({ status, overdue }: { status: string; overdue?: boolean }) {
  if (overdue) return <span className="a-pill pill-overdue">Overdue</span>;
  return <span className={`a-pill pill-${status}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="a-empty">
      <h2 className="p-h">{title}</h2>
      {children}
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="a-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="a-skel" />
      ))}
    </div>
  );
}

export function Activity({ items }: { items: ActivityItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="a-activity" aria-label="Automation activity">
      {items.map((a, i) => (
        <li key={i}>
          <span className={`a-dot ${a.status === "ok" ? "" : a.status}`} aria-hidden="true" />
          {a.label}
          {a.status === "pending" ? " (sending…)" : ""} · {timeAgo(a.at)}
        </li>
      ))}
    </ul>
  );
}

/** Runs an async action with busy state and a friendly error. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="a-error" role="alert">
      {error}
    </p>
  );
}
