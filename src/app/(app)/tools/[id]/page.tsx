"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ToolIcon, iconFor } from "@/components/ToolIcon";
import { ErrorNote, Loading, useAction } from "@/components/ui";
import { PrivacyNote, PrivateTag } from "@/components/Privacy";
import { CATEGORY_LABEL, CONDITION_LABEL, AVAILABILITY_LABEL, formatRange, fullDate, listedAgo, localIsoDate, memberSince, toolPhoto } from "@/lib/labels";
import { FarNote, LocationForm } from "@/components/Location";
import { formatDistance } from "../../../../../convex/lib/geo";

export default function ToolPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const tool = useQuery(api.tools.get, { toolId: id as Id<"tools"> });
  const ladder = useQuery(api.loans.canRequest, {});
  const me = useQuery(api.users.me, {});
  const request = useMutation(api.loans.request);
  const [start, setStart] = useState(localIsoDate(1));
  const [end, setEnd] = useState(localIsoDate(2));
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();

  if (tool === undefined) return <Loading rows={2} />;
  if (tool === null)
    return (
      <div className="a-empty">
        <h1 className="p-h">This tool isn&apos;t available any more</h1>
        <p><Link className="p-link" href="/tools">Back to all tools</Link></p>
      </div>
    );

  const photo = toolPhoto(tool.name);
  const units = me?.units ?? "mi";
  // Far tools: shorter loans (the server enforces this too).
  const lastDay = (from: string) => {
    if (!tool.far) return undefined;
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + tool.farMaxDays - 1);
    return d.toISOString().slice(0, 10);
  };
  const blocked = (ladder ? !ladder.allowed : false) || tool.needsLocation || tool.farMissing.length > 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(() =>
      request({ toolId: tool.id, startDate: start, endDate: end, message: message || undefined }),
    );
    if (ok) router.push("/requests?sent=1");
  };

  return (
    <>
      <p style={{ margin: "0 0 18px" }}><Link className="p-link" href="/tools">← All tools</Link></p>
      <div className="a-grid-2">
        <section className="a-card" aria-labelledby="tool-h">
          <div className="a-tool-head">
            <span className="a-tool-img">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" />
              ) : (
                <span className="t-ic" style={{ width: 72, height: 72 }}><ToolIcon kind={iconFor(tool.category, tool.name)} size={46} /></span>
              )}
            </span>
            <div>
              <h1 id="tool-h" className="p-h" style={{ fontSize: 30, margin: 0 }}>{tool.name}</h1>
              <div className="a-meta">
                <span>{CATEGORY_LABEL[tool.category]}</span>
                <span>Condition: {CONDITION_LABEL[tool.condition]}</span>
                <span className={`a-pill pill-${tool.availability}`}>{AVAILABILITY_LABEL[tool.availability]}</span>
                <time dateTime={new Date(tool.listedAt).toISOString()} title={fullDate(tool.listedAt)}>{listedAgo(tool.listedAt)}</time>
              </div>
            </div>
          </div>
          <p style={{ margin: "20px 0 0" }}>{tool.description}</p>
          {tool.includedItems && <p className="a-muted" style={{ margin: "10px 0 0" }}><strong>What&apos;s included:</strong> {tool.includedItems}</p>}
          <p className="a-muted" style={{ margin: "10px 0 0" }}><strong>Longest loan:</strong> {tool.maxDays} day{tool.maxDays === 1 ? "" : "s"}</p>
          <div className="a-private">
            <b>Lent by {tool.isMine ? "you" : tool.owner.firstName}{tool.owner.trustedLender ? " · Trusted Lender" : ""}</b>
            {tool.owner.area ? `${tool.owner.area}. ` : ""}
            {tool.approxKm != null ? `${formatDistance(tool.approxKm, units)} from you. ` : ""}
            Member since {memberSince(tool.owner.memberSince)}.
            {tool.pickupNotes && (
              <><br /><strong>Pickup details</strong> <PrivateTag>{tool.isMine ? "Only borrowers you approve see this" : "Shared with you"}</PrivateTag><br />{tool.pickupNotes}</>
            )}
          </div>
          {!tool.pickupNotes && !tool.isMine && (
            <PrivacyNote>Pickup details are shared with you only after the lender approves your request.</PrivacyNote>
          )}
          {tool.booked.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <strong>Already booked</strong>
              <ul className="a-muted" style={{ margin: "6px 0 0", paddingLeft: 20 }}>
                {tool.booked.map((b, i) => <li key={i}>{formatRange(b.startDate, b.endDate)}</li>)}
              </ul>
            </div>
          )}
        </section>

        <section className="a-card" aria-labelledby="ask-h">
          <h2 id="ask-h" className="p-h">Ask to borrow</h2>
          {tool.isMine ? (
            <p className="a-muted">This is your tool. Manage it under <Link className="p-link" href="/listings">My listings</Link>.</p>
          ) : tool.paused ? (
            <p className="a-note">The lender has paused this tool for now. Try again later.</p>
          ) : tool.needsLocation ? (
            <>
              <p className="a-muted" style={{ margin: "8px 0 16px" }}>
                First, add your ZIP or postcode so {tool.owner.firstName} can see roughly how far away you are.
              </p>
              <LocationForm />
            </>
          ) : (
            <form className="a-form" onSubmit={submit} style={{ marginTop: 16 }}>
              {tool.far && tool.approxKm != null && <FarNote km={tool.approxKm} units={units} who="borrower" />}
              {tool.farMissing.length > 0 && (
                <p className="a-note">
                  You can&apos;t ask for this one yet. You still need {tool.farMissing.join(" and ")}. Tools closer to
                  you don&apos;t have this rule.
                </p>
              )}
              <div className="a-two">
                <div className="a-field">
                  <label htmlFor="start">From</label>
                  <input id="start" className="a-input" type="date" required min={localIsoDate(0)} value={start} onChange={(e) => { const v = e.target.value; setStart(v); const max = lastDay(v); if (v > end || (max && end > max)) setEnd(v); }} />
                </div>
                <div className="a-field">
                  <label htmlFor="end">Until</label>
                  <input id="end" className="a-input" type="date" required min={start} max={lastDay(start)} value={end} onChange={(e) => setEnd(e.target.value)} />
                </div>
              </div>
              <div className="a-field">
                <label htmlFor="msg">Message to {tool.owner.firstName} <span className="a-hint">(optional)</span></label>
                <textarea id="msg" className="a-input" maxLength={300} placeholder="What's it for? When could you pick it up?" value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>
              {ladder && !ladder.allowed && (
                <p className="a-note">New members can borrow one tool at a time until their first on-time return. You already have an open request or loan.</p>
              )}
              <ErrorNote error={error} />
              <button className="p-btn p-btn-solid" type="submit" disabled={busy || blocked}>
                {busy ? "Sending…" : "Send request"}
              </button>
              <p className="a-hint" style={{ margin: 0 }}>{tool.owner.firstName} gets a message and answers within 48 hours, or the request expires.</p>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
