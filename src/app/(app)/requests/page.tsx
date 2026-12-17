"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Activity, Empty, ErrorNote, Loading, PageTitle, StatusPill, useAction } from "@/components/ui";
import { ReportProblem, TrackRecord } from "@/components/LoanParts";
import { formatDate, formatRange } from "@/lib/labels";
import { PrivateTag } from "@/components/Privacy";
import { formatDistance } from "../../../../convex/lib/geo";

function SentBanner() {
  const sent = useSearchParams().get("sent") === "1";
  if (!sent) return null;
  return <p className="a-ok" role="status" style={{ marginBottom: 20 }}>Request sent. The lender will get a message and you&apos;ll see their answer here.</p>;
}

export default function MyRequestsPage() {
  const loans = useQuery(api.loans.myRequests, {});
  const units = useQuery(api.users.me, {})?.units ?? "mi";
  const cancel = useMutation(api.loans.cancel);
  const { busy, error, run } = useAction();

  return (
    <>
      <PageTitle title="My requests" intro="Tools you asked to borrow, newest first." />
      <Suspense fallback={null}>
        <SentBanner />
      </Suspense>
      <ErrorNote error={error} />
      {loans === undefined ? (
        <Loading />
      ) : loans.length === 0 ? (
        <Empty title="No requests yet">
          <p>Find something to borrow in <Link className="p-link" href="/tools">All tools</Link>.</p>
        </Empty>
      ) : (
        <ul className="a-list">
          {loans.map((l) => (
            <li key={l.id} className="a-card">
              <div className="a-row">
                <div>
                  <h2 className="p-h"><Link className="p-link" href={`/tools/${l.tool.id}`}>{l.tool.name}</Link></h2>
                  <div className="a-meta"><span>{formatRange(l.startDate, l.endDate)}</span><span>Lent by {l.other.firstName}</span>
                    {l.approxKm != null && <span>{formatDistance(l.approxKm, units)} away</span>}
                    {l.far && <span className="t-far">Far away</span>}
                  </div>
                </div>
                <StatusPill status={l.status} overdue={l.overdue} />
              </div>

              {l.status === "requested" && <p className="a-hint" style={{ marginTop: 12 }}>Waiting for {l.other.firstName} to answer. Requests expire after 48 hours.</p>}
              {l.status === "approved" && (
                <div className="a-sub">
                  {l.overdue ? (
                    <p className="a-note">This was due back on {formatDate(l.endDate)}. Please return it as soon as you can.</p>
                  ) : (
                    <p className="a-ok">Approved. Please return it by {formatDate(l.endDate)}.</p>
                  )}
                  <h3 className="a-legend" style={{ marginTop: 14 }}>Pickup details <PrivateTag>Only you can see this</PrivateTag></h3>
                  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>
                    {l.tool.pickupNotes ?? `${l.other.firstName} hasn't added pickup details yet. Their rough area: ${l.other.area ?? "not set"}.`}
                  </p>
                  {l.tool.includedItems && <p className="a-hint" style={{ marginTop: 8 }}>Comes with: {l.tool.includedItems}</p>}
                  <div style={{ marginTop: 10 }}><TrackRecord p={l.other} /></div>
                </div>
              )}
              {l.status === "returned" && (
                <p className="a-hint" style={{ marginTop: 12 }}>{l.returnedOnTime === false ? "Returned late." : "Returned on time. Thank you!"}</p>
              )}
              {l.openReports > 0 && <p className="a-note" style={{ marginTop: 12 }}>A problem was reported on this loan. An admin is looking at it.</p>}

              <div className="a-actions">
                {l.status === "requested" && (
                  <button className="p-btn p-btn-line" disabled={busy} type="button" onClick={() => void run(() => cancel({ loanId: l.id }))}>Cancel request</button>
                )}
                {(l.status === "approved" || l.status === "returned") && <ReportProblem loanId={l.id} />}
              </div>
              <Activity items={l.activity} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
