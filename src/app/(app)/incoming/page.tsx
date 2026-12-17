"use client";

import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Activity, Empty, ErrorNote, Loading, PageTitle, StatusPill, useAction } from "@/components/ui";
import { MarkReturned, ReportProblem, TrackRecord } from "@/components/LoanParts";
import { formatDate, formatRange } from "@/lib/labels";
import { PrivacyNote } from "@/components/Privacy";
import { FarNote } from "@/components/Location";
import { formatDistance } from "../../../../convex/lib/geo";

export default function IncomingPage() {
  const loans = useQuery(api.loans.incoming, {});
  const units = useQuery(api.users.me, {})?.units ?? "mi";
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const handedOver = useMutation(api.loans.markHandedOver);
  const { busy, error, run } = useAction();

  const waiting = loans?.filter((l) => l.status === "requested") ?? [];
  const active = loans?.filter((l) => l.status === "approved") ?? [];
  const past = loans?.filter((l) => l.status !== "requested" && l.status !== "approved") ?? [];

  return (
    <>
      <PageTitle title="Incoming requests" intro="Neighbors who want to borrow your tools. You decide every time." />
      <ErrorNote error={error} />
      {loans === undefined ? (
        <Loading />
      ) : loans.length === 0 ? (
        <Empty title="No requests yet">
          <p>When someone asks to borrow one of <Link className="p-link" href="/listings">your tools</Link>, it shows up here.</p>
        </Empty>
      ) : (
        <>
          {waiting.length > 0 && <h2 className="a-section">Waiting for your answer</h2>}
          <ul className="a-list">
            {waiting.map((l) => (
              <li key={l.id} className="a-card">
                <div className="a-row">
                  <div>
                    <h3 className="p-h">{l.other.firstName} wants your {l.tool.name}</h3>
                    <div className="a-meta">
                      <span>{formatRange(l.startDate, l.endDate)}</span>
                      {l.approxKm != null && <span>{formatDistance(l.approxKm, units)} away</span>}
                    </div>
                  </div>
                  <StatusPill status={l.status} />
                </div>
                {l.far && l.approxKm != null && <FarNote km={l.approxKm} units={units} who="lender" />}
                {l.message && <blockquote className="a-quote">“{l.message}”</blockquote>}
                <div className="a-sub"><TrackRecord p={l.other} /></div>
                <div className="a-actions">
                  <button className="p-btn p-btn-solid" disabled={busy} type="button" onClick={() => void run(() => approve({ loanId: l.id }))}>Approve</button>
                  <button className="p-btn p-btn-line" disabled={busy} type="button" onClick={() => void run(() => decline({ loanId: l.id }))}>Decline</button>
                </div>
                <PrivacyNote>Approving shares your pickup details with {l.other.firstName} only. Other requests for the same days are declined for you.</PrivacyNote>
                <Activity items={l.activity} />
              </li>
            ))}
          </ul>

          {active.length > 0 && <h2 className="a-section">Out on loan</h2>}
          <ul className="a-list">
            {active.map((l) => (
              <li key={l.id} className="a-card">
                <div className="a-row">
                  <div>
                    <h3 className="p-h">{l.tool.name} with {l.other.firstName}</h3>
                    <div className="a-meta"><span>{formatRange(l.startDate, l.endDate)}</span><span>Due back {formatDate(l.endDate)}</span></div>
                  </div>
                  <StatusPill status={l.status} overdue={l.overdue} />
                </div>
                {l.overdue && <p className="a-note" style={{ marginTop: 12 }}>This is late. LendLoop sends {l.other.firstName} a friendly reminder every day until it&apos;s back.</p>}
                <div className="a-actions">
                  {!l.handedOver && (
                    <button className="p-btn p-btn-line" disabled={busy} type="button" onClick={() => void run(() => handedOver({ loanId: l.id }))}>I handed it over</button>
                  )}
                  <MarkReturned loanId={l.id} />
                </div>
                <Activity items={l.activity} />
              </li>
            ))}
          </ul>

          {past.length > 0 && <h2 className="a-section">Past</h2>}
          <ul className="a-list">
            {past.map((l) => (
              <li key={l.id} className="a-card">
                <div className="a-row">
                  <div>
                    <h3 className="p-h">{l.tool.name} · {l.other.firstName}</h3>
                    <div className="a-meta"><span>{formatRange(l.startDate, l.endDate)}</span></div>
                  </div>
                  <StatusPill status={l.status} />
                </div>
                {l.openReports > 0 && <p className="a-note" style={{ marginTop: 12 }}>A problem was reported. An admin is looking at it.</p>}
                {l.status === "returned" && <div className="a-actions"><ReportProblem loanId={l.id} /></div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
