"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  COUNTRIES,
  COUNTRY_LABEL,
  FAR_MAX_DAYS,
  FAR_MIN_ON_TIME,
  POSTCODE_EXAMPLE,
  POSTCODE_NAME,
  formatDistance,
  type Country,
  type Units,
} from "../../convex/lib/geo";
import { PrivacyNote } from "./Privacy";
import { ErrorNote, useAction } from "./ui";
import { UserError } from "@/lib/errors";

type Found = { country: Country; label: string; lat: number; lng: number };

async function lookup(body: object): Promise<Found> {
  const res = await fetch("/api/geo/lookup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<Found> & { error?: string };
  if (!res.ok || !data.label) throw new UserError(data.error ?? "Something went wrong. Please try again.");
  return data as Found;
}

/** Asks the browser once. Rounded to 0.01 degrees (about 1 km) before it leaves the device. */
function roughPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new UserError("This browser can't share a location. Type your ZIP or postcode instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: Math.round(p.coords.latitude * 100) / 100,
          lng: Math.round(p.coords.longitude * 100) / 100,
        }),
      (e) =>
        reject(
          new UserError(
            e.code === e.PERMISSION_DENIED
              ? "Location is turned off for this site. Type your ZIP or postcode instead."
              : "We couldn't get your location. Type your ZIP or postcode instead.",
          ),
        ),
      { enableHighAccuracy: false, maximumAge: 10 * 60 * 1000, timeout: 10_000 },
    );
  });
}

/** ZIP/postcode field plus "Use my location". Saves only the centre of the postal area. */
export function LocationForm({ onDone, initialCountry = "US" }: { onDone?: () => void; initialCountry?: Country }) {
  const setLocation = useMutation(api.users.setLocation);
  const [country, setCountry] = useState<Country>(initialCountry);
  const [postcode, setPostcode] = useState("");
  const { busy, error, run } = useAction();

  const save = async (get: () => Promise<Found>) => {
    const ok = await run(async () => {
      const f = await get();
      await setLocation({ country: f.country, lat: f.lat, lng: f.lng, label: f.label });
    });
    if (ok) onDone?.();
  };

  return (
    <form
      className="a-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save(() => lookup({ country, postcode }));
      }}
    >
      <div className="loc-fields">
        <div className="a-field">
          <label htmlFor="loc-country">Country</label>
          <select
            id="loc-country"
            className="a-input"
            value={country}
            onChange={(e) => setCountry(e.target.value as Country)}
          >
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {COUNTRY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="a-field">
          <label htmlFor="loc-code">Your {POSTCODE_NAME[country]}</label>
          <input
            id="loc-code"
            className="a-input"
            required
            maxLength={10}
            autoComplete="postal-code"
            placeholder={`e.g. ${POSTCODE_EXAMPLE[country]}`}
            value={postcode}
            onChange={(e) => setPostcode(e.target.value)}
          />
        </div>
      </div>
      <div className="a-row" style={{ justifyContent: "flex-start", gap: 10 }}>
        <button className="p-btn p-btn-solid" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button className="p-btn p-btn-line" type="button" disabled={busy} onClick={() => void save(async () => lookup(await roughPosition()))}>
          Use my location
        </button>
      </div>
      <ErrorNote error={error} />
      <PrivacyNote className="priv-tight">
        We keep only your area (about 1 km), never your address or exact location. Neighbors see a rough
        distance like &ldquo;About 3 mi&rdquo;, never where you are.
      </PrivacyNote>
    </form>
  );
}

/** Miles / km switch. */
export function UnitsSwitch({ units }: { units: Units }) {
  const setUnits = useMutation(api.users.setUnits);
  return (
    <span className="seg" role="group" aria-label="Distance units">
      {(["mi", "km"] as const).map((u) => (
        <button key={u} type="button" aria-pressed={units === u} onClick={() => void setUnits({ units: u })}>
          {u === "mi" ? "Miles" : "Km"}
        </button>
      ))}
    </span>
  );
}

/** Set your area, or see which area distances are measured from. On "All tools" and "My listings". */
export function LocationBar({ forLending = false }: { forLending?: boolean }) {
  const me = useQuery(api.users.me, {});
  const clear = useMutation(api.users.clearLocation);
  const [editing, setEditing] = useState(false);
  if (!me) return null;

  if (!me.location || editing) {
    return (
      <section className="a-card loc-card" aria-labelledby="loc-h">
        <h2 id="loc-h" className="p-h">
          {me.location ? "Change your area" : forLending ? "Where are your tools?" : "See how far each tool is"}
        </h2>
        <p className="a-muted" style={{ margin: "4px 0 14px" }}>
          {forLending
            ? "Add your ZIP or postcode so borrowers can see roughly how far away you are."
            : "Add your ZIP or postcode."}{" "}
          Works in the US, the UK and Canada.
        </p>
        <LocationForm onDone={() => setEditing(false)} initialCountry={me.location?.country ?? "US"} />
        {editing && (
          <p style={{ margin: "12px 0 0" }}>
            <button type="button" className="p-link-btn" onClick={() => setEditing(false)}>
              Keep {me.location!.label}
            </button>
          </p>
        )}
      </section>
    );
  }

  return (
    <div className="loc-bar">
      <span>
        {forLending ? "Your area: " : "Distances from "}
        <strong>{me.location.label}</strong>
      </span>
      <button type="button" className="p-link-btn" onClick={() => setEditing(true)}>
        Change
      </button>
      <button type="button" className="p-link-btn" onClick={() => void clear({})}>
        Remove
      </button>
      <UnitsSwitch units={me.units} />
    </div>
  );
}

/** "Far away, about 60 km" with the extra rules, for borrower and lender alike. */
export function FarNote({ km, units, who }: { km: number; units: Units; who: "borrower" | "lender" }) {
  return (
    <p className="a-note far-note">
      <strong>Far away, {formatDistance(km, units).toLowerCase()}.</strong>{" "}
      {who === "borrower"
        ? `Far requests need ${FAR_MIN_ON_TIME} on-time returns and no open problem reports, and loans are up to ${FAR_MAX_DAYS} days. The lender still decides.`
        : `Getting it back takes more effort. This borrower has ${FAR_MIN_ON_TIME}+ on-time returns and no open reports, and the loan is ${FAR_MAX_DAYS} days or less. It's still your call.`}
    </p>
  );
}

/** Small distance text for cards and lists. */
export function DistanceText({ km, units }: { km: number | null; units: Units }) {
  if (km == null) return <span>Distance unknown</span>;
  return <span>{formatDistance(km, units)}</span>;
}
