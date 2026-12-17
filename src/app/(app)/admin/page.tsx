"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Empty, ErrorNote, Loading, PageTitle, StatusPill, useAction } from "@/components/ui";
import { REPORT_KINDS } from "@/components/LoanParts";
import { CATEGORY_LABEL, formatRange, memberSince, timeAgo } from "@/lib/labels";

const TABS = { loans: "Loans", listings: "Listings", neighbors: "Neighbors", automation: "Automation" } as const;
type Tab = keyof typeof TABS;

function LoansTab() {
  const [onlyReported, setOnlyReported] = useState(false);
  const loans = useQuery(api.admin.allLoans, { onlyReported });
  const resolve = useMutation(api.admin.resolveReport);
  const { busy, error, run } = useAction();
  return (
    <>
      <label className="a-switch" style={{ marginBottom: 16 }}>
        <input type="checkbox" checked={onlyReported} onChange={(e) => setOnlyReported(e.target.checked)} /> Only loans with open reports
      </label>
      <ErrorNote error={error} />
      {loans === undefined ? <Loading /> : loans.length === 0 ? <Empty title="Nothing here" /> : (
        <table className="a-table">
          <thead><tr><th>Tool</th><th>Lender → borrower</th><th>Dates</th><th>Status</th><th>Reports</th></tr></thead>
          <tbody>
            {loans.map((l) => (
              <tr key={l.id}>
                <td>{l.tool}</td>
                <td>{l.lender} → {l.borrower}</td>
                <td>{formatRange(l.startDate, l.endDate)}</td>
                <td><StatusPill status={l.status} overdue={l.overdue} /></td>
                <td>
                  {l.reports.length === 0 ? "None" : l.reports.map((r) => (
                    <div key={r.id} style={{ marginBottom: 8 }}>
                      <strong>{REPORT_KINDS[r.kind]}</strong> · {timeAgo(r.at)}
                      <div style={{ whiteSpace: "pre-wrap" }}>{r.note}</div>
                      <button className="p-btn p-btn-line" style={{ minHeight: 40, marginTop: 6 }} disabled={busy} type="button" onClick={() => void run(() => resolve({ reportId: r.id }))}>Mark resolved</button>
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function ListingsTab() {
  const tools = useQuery(api.admin.allListings, {});
  const remove = useMutation(api.admin.removeListing);
  const restore = useMutation(api.admin.restoreListing);
  const [reason, setReason] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();
  return (
    <>
      <ErrorNote error={error} />
      {tools === undefined ? <Loading /> : tools.length === 0 ? <Empty title="No listings yet" /> : (
        <table className="a-table">
          <thead><tr><th>Tool</th><th>Owner</th><th>State</th><th>Action</th></tr></thead>
          <tbody>
            {tools.map((t) => (
              <tr key={t.id}>
                <td>{t.name}<div className="a-hint">{CATEGORY_LABEL[t.category]}</div></td>
                <td>{t.owner}</td>
                <td>{t.removed ? `Removed: ${t.removedReason ?? ""}` : t.paused ? "Paused" : "Listed"}</td>
                <td>
                  {t.removed ? (
                    <button className="p-btn p-btn-line" disabled={busy} type="button" onClick={() => void run(() => restore({ toolId: t.id }))}>Undo removal</button>
                  ) : (
                    <form className="a-admin-reason" onSubmit={(e) => { e.preventDefault(); void run(() => remove({ toolId: t.id, reason: reason[t.id] ?? "" })); }}>
                      <label className="sr-only" htmlFor={`r-${t.id}`}>Reason for removing {t.name}</label>
                      <input id={`r-${t.id}`} className="a-input" style={{ minWidth: 180 }} required minLength={3} maxLength={200} placeholder="Reason (required)" value={reason[t.id] ?? ""} onChange={(e) => setReason((p) => ({ ...p, [t.id]: e.target.value }))} />
                      <button className="p-btn p-btn-danger" disabled={busy} type="submit">Remove</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function NeighborsTab() {
  const users = useQuery(api.admin.users, {});
  const setTrusted = useMutation(api.admin.setTrustedLender);
  const { busy, error, run } = useAction();
  return (
    <>
      <p className="a-hint" style={{ marginTop: 0 }}>Admin rights are granted from the command line only, never from this page.</p>
      <ErrorNote error={error} />
      {users === undefined ? <Loading /> : (
        <table className="a-table">
          <thead><tr><th>Neighbor</th><th>Returns</th><th>Role</th><th>Trusted Lender</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.firstName}<div className="a-hint">{memberSince(u.memberSince)}</div></td>
                <td>{u.onTimeReturns} on time, {u.lateReturns} late</td>
                <td>{u.role === "admin" ? "Admin" : "Member"}</td>
                <td>
                  <label className="a-switch">
                    <input type="checkbox" checked={u.trustedLender} disabled={busy} onChange={(e) => void run(() => setTrusted({ userId: u.id, trusted: e.target.checked }))} />
                    <span className="sr-only">Trusted Lender: {u.firstName}</span>
                    {u.trustedLender ? "Yes" : "No"}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function AutomationTab() {
  const a = useQuery(api.admin.automation, {});
  const retry = useMutation(api.admin.retryDelivery);
  const { busy, error, run } = useAction();
  if (a === undefined) return <Loading />;
  const rows = (list: typeof a.failed, canRetry: boolean) => (
    <table className="a-table" style={{ marginBottom: 24 }}>
      <thead><tr><th>Event</th><th>Tries</th><th>Last error</th><th>When</th>{canRetry && <th>Action</th>}</tr></thead>
      <tbody>
        {list.map((d) => (
          <tr key={d.id}>
            <td>{d.event}</td><td>{d.attempts}</td><td>{d.lastError ?? "—"}</td><td>{timeAgo(d.at)}</td>
            {canRetry && <td><button className="p-btn p-btn-line" disabled={busy} type="button" onClick={() => void run(() => retry({ deliveryId: d.id as Id<"deliveries"> }))}>Retry</button></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <>
      <ErrorNote error={error} />
      <h2 className="a-section">Failed messages to n8n</h2>
      {a.failed.length ? rows(a.failed, true) : <p className="a-ok">None. Everything was delivered.</p>}
      <h2 className="a-section">Waiting to send</h2>
      {a.pending.length ? rows(a.pending, false) : <p className="a-hint">Nothing waiting.</p>}
      <h2 className="a-section">Overdue reminders</h2>
      {a.reminders.length ? (
        <table className="a-table" style={{ marginBottom: 24 }}>
          <thead><tr><th>Loan</th><th>Day</th><th>Status</th><th>Updated</th></tr></thead>
          <tbody>{a.reminders.map((r) => <tr key={r.id}><td>{String(r.loanId).slice(-6)}</td><td>{r.date}</td><td>{r.status}</td><td>{timeAgo(r.at)}</td></tr>)}</tbody>
        </table>
      ) : <p className="a-hint">No reminders sent yet.</p>}
      <h2 className="a-section">n8n workflow errors</h2>
      {a.errors.length ? (
        <table className="a-table">
          <thead><tr><th>Workflow</th><th>Step</th><th>Message</th><th>When</th></tr></thead>
          <tbody>{a.errors.map((e) => <tr key={e.id}><td>{e.workflow}</td><td>{e.node ?? "—"}</td><td>{e.message}</td><td>{timeAgo(e.at)}</td></tr>)}</tbody>
        </table>
      ) : <p className="a-ok">No errors reported.</p>}
    </>
  );
}

export default function AdminPage() {
  const me = useQuery(api.users.me, {});
  const [tab, setTab] = useState<Tab>("loans");
  if (me === undefined) return <Loading rows={1} />;
  // The server refuses every admin query for non-admins; this only avoids showing an empty page.
  if (!me?.isAdmin) return <Empty title="Admins only"><p>This page is for LendLoop admins.</p></Empty>;
  return (
    <>
      <PageTitle title="Admin" intro="Every action here is checked on the server and logged." />
      <div className="a-tabs" role="tablist" aria-label="Admin sections">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className="a-chip" type="button" onClick={() => setTab(t)}>{TABS[t]}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "loans" && <LoansTab />}
        {tab === "listings" && <ListingsTab />}
        {tab === "neighbors" && <NeighborsTab />}
        {tab === "automation" && <AutomationTab />}
      </div>
    </>
  );
}
