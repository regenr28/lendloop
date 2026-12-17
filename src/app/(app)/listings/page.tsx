"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { LocationBar } from "@/components/Location";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Empty, ErrorNote, Loading, PageTitle, useAction } from "@/components/ui";
import { AVAILABILITY_LABEL, CATEGORY_LABEL, CONDITION_LABEL } from "@/lib/labels";

function AreaSetting() {
  const me = useQuery(api.users.me, {});
  const setArea = useMutation(api.users.setArea);
  const [area, setValue] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  if (!me) return null;
  const value = area ?? me.area ?? "";
  return (
    <form
      className="a-card a-form"
      style={{ marginBottom: 20 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setSaved(await run(() => setArea({ area: value })));
      }}
    >
      <div className="a-field">
        <label htmlFor="area">Your rough area <span className="a-hint">(shown to borrowers before you approve)</span></label>
        <div className="a-row" style={{ flexWrap: "nowrap" }}>
          <input id="area" className="a-input" maxLength={60} placeholder="e.g. Near Elm Park" value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); }} />
          <button className="p-btn p-btn-line" disabled={busy} type="submit">Save</button>
        </div>
        <span className="a-hint">Keep it general, like a park or a street corner. Never your house number.</span>
      </div>
      {saved && <p className="a-ok" role="status">Saved.</p>}
      <ErrorNote error={error} />
    </form>
  );
}

export default function MyListingsPage() {
  const tools = useQuery(api.tools.mine, {});
  const setPaused = useMutation(api.tools.setPaused);
  const remove = useMutation(api.tools.remove);
  const { busy, error, run } = useAction();

  const del = (id: Id<"tools">, name: string) => {
    if (window.confirm(`Delete "${name}"? Waiting requests will be cancelled.`)) void run(() => remove({ toolId: id }));
  };

  return (
    <>
      <PageTitle
        title="My listings"
        intro="Tools you lend. Pause a tool while you need it yourself."
        action={<Link className="p-btn p-btn-solid" href="/listings/new">List a tool</Link>}
      />
      <LocationBar forLending />
      <AreaSetting />
      <ErrorNote error={error} />
      {tools === undefined ? (
        <Loading />
      ) : tools.length === 0 ? (
        <Empty title="You haven't listed anything yet">
          <p>Got a drill in a drawer? <Link className="p-link" href="/listings/new">List it in a minute</Link>.</p>
        </Empty>
      ) : (
        <ul className="a-list">
          {tools.map((t) => (
            <li key={t.id} className="a-card">
              <div className="a-row">
                <div>
                  <h2 className="p-h">{t.name}</h2>
                  <div className="a-meta">
                    <span>{CATEGORY_LABEL[t.category]}</span>
                    <span>{CONDITION_LABEL[t.condition]}</span>
                    <span>Up to {t.maxDays} day{t.maxDays === 1 ? "" : "s"}</span>
                  </div>
                </div>
                <span className={`a-pill pill-${t.availability}`}>{AVAILABILITY_LABEL[t.availability]}</span>
              </div>
              {t.pendingRequests > 0 && (
                <p className="a-note" style={{ marginTop: 12 }}>
                  {t.pendingRequests} request{t.pendingRequests === 1 ? "" : "s"} waiting. <Link className="p-link" href="/incoming">Answer now</Link>
                </p>
              )}
              <div className="a-actions">
                <label className="a-switch">
                  <input type="checkbox" checked={!t.paused} disabled={busy} onChange={(e) => void run(() => setPaused({ toolId: t.id, paused: !e.target.checked }))} />
                  {t.paused ? "Paused" : "Available to lend"}
                </label>
                <Link className="p-btn p-btn-line" href={`/listings/${t.id}`}>Edit</Link>
                <button className="p-btn p-btn-danger" type="button" disabled={busy} onClick={() => del(t.id, t.name)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
