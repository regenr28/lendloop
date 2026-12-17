"use client";

import { useEffect, useState } from "react";
import { CATEGORIES, CATEGORY_LABEL, CONDITIONS, CONDITION_LABEL, type Category, type Condition } from "@/lib/labels";
import { ErrorNote, useAction } from "./ui";
import { PrivateTag } from "./Privacy";

export type ToolInput = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  maxDays: number;
  includedItems?: string;
  pickupNotes?: string;
};

const EMPTY: ToolInput = { name: "", category: "power_tools", condition: "good", description: "", maxDays: 3, includedItems: "", pickupNotes: "" };

/** List or edit a tool. Optional AI helper suggests category, condition and description from the name only. */
export function ToolForm({ initial, submitLabel, onSubmit }: { initial?: ToolInput; submitLabel: string; onSubmit: (t: ToolInput) => Promise<unknown> }) {
  const [t, setT] = useState<ToolInput>(initial ?? EMPTY);
  const { busy, error, run } = useAction();
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const set = <K extends keyof ToolInput>(k: K, val: ToolInput[K]) => setT((p) => ({ ...p, [k]: val }));

  useEffect(() => {
    fetch("/api/listing-helper")
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d: { enabled: boolean }) => setAiEnabled(d.enabled))
      .catch(() => setAiEnabled(false));
  }, []);

  const suggest = async () => {
    setAiBusy(true);
    setAiNote(null);
    try {
      const res = await fetch("/api/listing-helper", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: t.name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiNote(data.error ?? "The helper couldn't make a suggestion. Please fill it in yourself.");
        return;
      }
      setT((p) => ({
        ...p,
        category: data.category,
        condition: p.condition,
        description: data.description,
        includedItems: p.includedItems || data.includedItems || "",
      }));
      setAiNote("Suggestion added. Please check it and change anything that isn't right.");
    } catch {
      setAiNote("The helper couldn't make a suggestion. Please fill it in yourself.");
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <form
      className="a-form a-card"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() =>
          onSubmit({ ...t, includedItems: t.includedItems || undefined, pickupNotes: t.pickupNotes || undefined }),
        );
      }}
    >
      <div className="a-field">
        <label htmlFor="name">Tool name</label>
        <input id="name" className="a-input" required minLength={2} maxLength={60} placeholder="e.g. Cordless drill" value={t.name} onChange={(e) => set("name", e.target.value)} />
        {aiEnabled && (
          <div className="a-row" style={{ justifyContent: "flex-start" }}>
            <button type="button" className="p-btn p-btn-line" style={{ minHeight: 44 }} disabled={aiBusy || t.name.trim().length < 2} onClick={suggest}>
              {aiBusy ? "Thinking…" : "Suggest the details for me"}
            </button>
            <PrivateTag>Only the tool name is sent</PrivateTag>
          </div>
        )}
        {aiNote && <p className="a-note" role="status">{aiNote}</p>}
      </div>
      <div className="a-two">
        <div className="a-field">
          <label htmlFor="category">Category</label>
          <select id="category" className="a-input" value={t.category} onChange={(e) => set("category", e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </div>
        <div className="a-field">
          <label htmlFor="condition">Condition</label>
          <select id="condition" className="a-input" value={t.condition} onChange={(e) => set("condition", e.target.value as Condition)}>
            {CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}
          </select>
        </div>
      </div>
      <div className="a-field">
        <label htmlFor="desc">Short description</label>
        <textarea id="desc" className="a-input" required maxLength={400} placeholder="What it's good for, anything to know before using it." value={t.description} onChange={(e) => set("description", e.target.value)} />
      </div>
      <div className="a-two">
        <div className="a-field">
          <label htmlFor="incl">What&apos;s included <span className="a-hint">(optional)</span></label>
          <input id="incl" className="a-input" maxLength={200} placeholder="e.g. 2 batteries, charger" value={t.includedItems ?? ""} onChange={(e) => set("includedItems", e.target.value)} />
        </div>
        <div className="a-field">
          <label htmlFor="days">Longest loan (days)</label>
          <input id="days" className="a-input" type="number" min={1} max={30} required value={t.maxDays} onChange={(e) => set("maxDays", Number(e.target.value))} />
        </div>
      </div>
      <div className="a-field">
        <label htmlFor="pickup">Pickup details <PrivateTag /></label>
        <textarea id="pickup" className="a-input" maxLength={300} placeholder="Where and when to pick it up. Only shown to a borrower you approve." value={t.pickupNotes ?? ""} onChange={(e) => set("pickupNotes", e.target.value)} />
      </div>
      <ErrorNote error={error} />
      <div><button className="p-btn p-btn-solid" type="submit" disabled={busy}>{busy ? "Saving…" : submitLabel}</button></div>
    </form>
  );
}
