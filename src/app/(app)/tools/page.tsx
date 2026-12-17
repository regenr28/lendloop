"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { ToolCard } from "@/components/ToolCard";
import { DistanceText, LocationBar } from "@/components/Location";
import { Empty, Loading, PageTitle } from "@/components/ui";
import {
  AVAILABILITY_LABEL,
  CATEGORIES,
  CATEGORY_LABEL,
  fullDate,
  listedAgo,
  type Category,
} from "@/lib/labels";
import { RADIUS_CHOICES, formatDistance, radiusKm } from "../../../../convex/lib/geo";

type Sort = "available" | "nearest" | "newest";

export default function AllToolsPage() {
  const [category, setCategory] = useState<Category | undefined>(undefined);
  const [radius, setRadius] = useState<number | null>(null); // in the viewer's units
  const [sort, setSort] = useState<Sort>("available");
  const me = useQuery(api.users.me, {});
  const tools = useQuery(api.tools.list, { category });

  const units = me?.units ?? "mi";
  const hasLocation = !!me?.location;
  const maxKm = radius != null && hasLocation ? radiusKm(radius, units) : null;

  const shown = (tools ?? [])
    .filter((t) => maxKm == null || (t.approxKm != null && t.approxKm <= maxKm))
    .sort((a, b) => {
      if (sort === "newest") return b.listedAt - a.listedAt;
      if (sort === "nearest") return (a.approxKm ?? Infinity) - (b.approxKm ?? Infinity) || a.name.localeCompare(b.name);
      return 0; // the server already sorts available first, then by name
    });

  return (
    <>
      <PageTitle title="All tools" intro="Tools your neighbors are lending. Pick one to ask for your dates." />
      <LocationBar />
      <ul className="a-chips" aria-label="Filter by category">
        <li>
          <button type="button" className="a-chip" aria-pressed={!category} onClick={() => setCategory(undefined)}>
            All
          </button>
        </li>
        {CATEGORIES.map((c) => (
          <li key={c}>
            <button type="button" className="a-chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
              {CATEGORY_LABEL[c]}
            </button>
          </li>
        ))}
      </ul>
      <div className="a-filters">
        <div className="a-field">
          <label htmlFor="f-radius">Distance</label>
          <select
            id="f-radius"
            className="a-input"
            disabled={!hasLocation}
            value={radius ?? ""}
            onChange={(e) => setRadius(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">{hasLocation ? "Any distance" : "Add your area first"}</option>
            {RADIUS_CHOICES[units].map((r) => (
              <option key={r} value={r}>
                Within {r} {units}
              </option>
            ))}
          </select>
        </div>
        <div className="a-field">
          <label htmlFor="f-sort">Sort</label>
          <select id="f-sort" className="a-input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="available">Available first</option>
            <option value="nearest" disabled={!hasLocation}>
              Nearest first
            </option>
            <option value="newest">Newest first</option>
          </select>
        </div>
      </div>
      {tools === undefined ? (
        <Loading />
      ) : shown.length === 0 ? (
        maxKm != null && tools.length > 0 ? (
          <Empty title={`Nothing within ${radius} ${units} yet`}>
            <p>Try a wider distance, or another category.</p>
          </Empty>
        ) : (
          <Empty title={category ? `No ${CATEGORY_LABEL[category].toLowerCase()} tools yet` : "No tools yet"}>
            <p>Have one to lend? Add it under My listings.</p>
          </Empty>
        )
      ) : (
        <>
          <p className="a-muted" aria-live="polite" style={{ margin: "0 0 12px" }}>
            {shown.length} tool{shown.length === 1 ? "" : "s"}
            {maxKm != null ? ` within ${radius} ${units}` : ""}
          </p>
          <ul className="p-grid">
            {shown.map((t) => {
              const distance = t.isMine ? "Yours" : t.approxKm != null ? formatDistance(t.approxKm, units) : null;
              return (
                <li key={t.id}>
                  <ToolCard
                    name={t.name}
                    category={t.category}
                    href={`/tools/${t.id}`}
                    label={[
                      t.name,
                      CATEGORY_LABEL[t.category],
                      AVAILABILITY_LABEL[t.availability],
                      distance && !t.isMine ? `${distance} away` : null,
                      t.far ? "far away" : null,
                      listedAgo(t.listedAt),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    footer={
                      <>
                        <span className="a-row" style={{ justifyContent: "flex-start", gap: 8 }}>
                          <span className={`a-pill pill-${t.availability}`}>{AVAILABILITY_LABEL[t.availability]}</span>
                          <span className="a-muted">
                            {t.isMine ? "Yours" : t.owner.firstName}
                            {t.owner.trustedLender ? " · Trusted Lender" : ""}
                          </span>
                        </span>
                        <span className="t-sub">
                          {!t.isMine && hasLocation && <DistanceText km={t.approxKm} units={units} />}
                          {t.far && <span className="t-far">Far away</span>}
                          <time dateTime={new Date(t.listedAt).toISOString()} title={fullDate(t.listedAt)}>
                            {listedAgo(t.listedAt)}
                          </time>
                        </span>
                      </>
                    }
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
