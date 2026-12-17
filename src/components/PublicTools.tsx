"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { ToolCard } from "./ToolCard";
import type { Category } from "@/lib/labels";
import { CATEGORY_LABEL, fullDate, listedAgo } from "@/lib/labels";

/** Read-only list from Convex: name, category and listing date only, newest first. */
export function PublicTools() {
  const data = useQuery(api.tools.publicList, {});
  return (
    <section aria-labelledby="p-avail">
      <div className="p-sec-head">
        <h2 id="p-avail" className="p-h p-h2">
          Available to borrow
        </h2>
        <p className="p-note" aria-live="polite">
          {data ? (
            <>
              <strong style={{ color: "#17251C" }}>
                {data.total} tool{data.total === 1 ? "" : "s"}
              </strong>{" "}
              ready to borrow, newest first. Sign in to see who&apos;s lending and how far away they are.
            </>
          ) : (
            "Loading tools…"
          )}
        </p>
      </div>
      {data === undefined ? (
        <ul className="p-grid" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="a-skel" style={{ height: 280 }} />
          ))}
        </ul>
      ) : data.tools.length === 0 ? (
        <div className="a-empty">
          <h2 className="p-h">No tools listed yet</h2>
          <p>Be the first: sign in and list a tool you rarely use.</p>
        </div>
      ) : (
        <ul className="p-grid">
          {data.tools.map((t) => (
            <li key={t.key}>
              <ToolCard
                name={t.name}
                category={t.category as Category}
                href="/tools"
                label={`${t.name}, ${CATEGORY_LABEL[t.category as Category]}, ${listedAgo(t.listedAt)}. Sign in to borrow`}
                footer={
                  <span className="t-sub">
                    <time dateTime={new Date(t.listedAt).toISOString()} title={fullDate(t.listedAt)}>
                      {listedAgo(t.listedAt)}
                    </time>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
