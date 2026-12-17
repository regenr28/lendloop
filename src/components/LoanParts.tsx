"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ErrorNote, useAction } from "./ui";
import { memberSince } from "@/lib/labels";
import { PrivacyNote } from "./Privacy";

export const REPORT_KINDS = {
  damage: "Something got damaged",
  missing_parts: "Parts are missing",
  not_returned: "It hasn't come back",
  other: "Something else",
} as const;
type Kind = keyof typeof REPORT_KINDS;

/** A neighbor's track record, shown before you lend or borrow. Counts only, no history details. */
export function TrackRecord({ p }: { p: { firstName: string; memberSince: number | null; onTimeReturns: number; lateReturns: number; trustedLender: boolean } }) {
  return (
    <div className="a-meta">
      <span><strong>{p.firstName}</strong>{p.trustedLender ? " · Trusted Lender" : ""}</span>
      {p.memberSince !== null && <span>{memberSince(p.memberSince)}</span>}
      <span>
        {p.onTimeReturns === 0 && p.lateReturns === 0
          ? "New to LendLoop"
          : `${p.onTimeReturns} on-time return${p.onTimeReturns === 1 ? "" : "s"}${p.lateReturns ? `, ${p.lateReturns} late` : ""}`}
      </span>
    </div>
  );
}

/** "Report a problem" disclosure. Either side of a loan can use it. */
export function ReportProblem({ loanId }: { loanId: Id<"loans"> }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("damage");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const create = useMutation(api.reports.create);
  const { busy, error, run } = useAction();
  if (sent) return <p className="a-ok" role="status">Thanks. An admin will look at your report.</p>;
  if (!open)
    return (
      <button type="button" className="p-btn p-btn-line" onClick={() => setOpen(true)}>
        Report a problem
      </button>
    );
  return (
    <form
      className="a-form a-sub"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => create({ loanId, kind, note }))) setSent(true);
      }}
    >
      <fieldset className="a-field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="a-legend">What happened?</legend>
        {(Object.keys(REPORT_KINDS) as Kind[]).map((k) => (
          <label key={k} className="a-radio">
            <input type="radio" name={`kind-${loanId}`} checked={kind === k} onChange={() => setKind(k)} /> {REPORT_KINDS[k]}
          </label>
        ))}
      </fieldset>
      <div className="a-field">
        <label htmlFor={`note-${loanId}`}>A few words about it</label>
        <textarea id={`note-${loanId}`} className="a-input" required minLength={5} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <PrivacyNote className="priv-tight">Only LendLoop admins see this. Please don&apos;t include phone numbers or addresses.</PrivacyNote>
      </div>
      <ErrorNote error={error} />
      <div className="a-actions" style={{ marginTop: 0 }}>
        <button className="p-btn p-btn-solid" disabled={busy} type="submit">Send report</button>
        <button className="p-btn p-btn-line" type="button" onClick={() => setOpen(false)}>Never mind</button>
      </div>
    </form>
  );
}

/** Lender confirms the return: all good, or something's wrong (creates a report). */
export function MarkReturned({ loanId }: { loanId: Id<"loans"> }) {
  const [problem, setProblem] = useState(false);
  const [note, setNote] = useState("");
  const markReturned = useMutation(api.loans.markReturned);
  const { busy, error, run } = useAction();
  if (!problem)
    return (
      <>
        <button className="p-btn p-btn-solid" type="button" disabled={busy} onClick={() => void run(() => markReturned({ loanId, allGood: true }))}>
          It&apos;s back, all good
        </button>
        <button className="p-btn p-btn-line" type="button" onClick={() => setProblem(true)}>
          It&apos;s back, but something&apos;s wrong
        </button>
        <ErrorNote error={error} />
      </>
    );
  return (
    <form
      className="a-form a-sub"
      style={{ flexBasis: "100%" }}
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => markReturned({ loanId, allGood: false, note }));
      }}
    >
      <div className="a-field">
        <label htmlFor={`ret-${loanId}`}>What&apos;s wrong?</label>
        <textarea id={`ret-${loanId}`} className="a-input" required minLength={5} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <span className="a-hint">The tool is marked returned and an admin sees your note.</span>
      </div>
      <ErrorNote error={error} />
      <div className="a-actions" style={{ marginTop: 0 }}>
        <button className="p-btn p-btn-solid" disabled={busy} type="submit">Mark returned and report</button>
        <button className="p-btn p-btn-line" type="button" onClick={() => setProblem(false)}>Back</button>
      </div>
    </form>
  );
}
