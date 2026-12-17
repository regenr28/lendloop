import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { modules } from "./test.setup";
import { addDays, todayUtc } from "./lib/dates";
import { signRequest } from "./lib/hmac";
import * as adminModule from "./admin";

const N8N_SECRET = "n".repeat(48);
process.env.N8N_TO_CONVEX_SECRET = N8N_SECRET;

const tool = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "18V drill with two batteries.",
  maxDays: 3,
  includedItems: "2 batteries, charger",
  pickupNotes: "12 Elm Street, ring the side door",
};

async function setup() {
  const t = convexTest(schema, modules);
  const as = (name: string) => t.withIdentity({ tokenIdentifier: `test|${name}`, subject: name, givenName: name });
  const ann = as("Ann"); // lender
  const ben = as("Ben"); // borrower
  const cat = as("Cat"); // another borrower
  const ada = as("Ada"); // admin
  for (const u of [ann, ben, cat, ada]) await u.mutation(api.users.ensure, {});
  const adaId = (await ada.query(api.users.me, {}))!.id;
  await t.mutation(internal.admin.setRole, { userId: adaId, role: "admin" });
  const toolId = await ann.mutation(api.tools.create, tool);
  return { t, ann, ben, cat, ada, toolId };
}

const day = (n: number) => addDays(todayUtc(), n);

describe("public page", () => {
  it("shows name and category only, and hides paused or removed tools", async () => {
    const { ann, t, toolId } = await setup();
    await ann.mutation(api.tools.create, { ...tool, name: "Tent", category: "camping" });
    const pub = await t.query(api.tools.publicList, {});
    expect(pub.total).toBe(2);
    for (const row of pub.tools) expect(Object.keys(row).sort()).toEqual(["category", "key", "listedAt", "name"]);

    await ann.mutation(api.tools.setPaused, { toolId, paused: true });
    expect((await t.query(api.tools.publicList, {})).tools.map((x) => x.name)).toEqual(["Tent"]);
  });
});

describe("role-based access control (enforced in Convex)", () => {
  it("rejects signed-out callers", async () => {
    const { t, toolId } = await setup();
    await expect(t.query(api.tools.list, {})).rejects.toThrow(/sign in/i);
    await expect(t.mutation(api.tools.create, tool)).rejects.toThrow(/sign in/i);
    await expect(t.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })).rejects.toThrow(
      /sign in/i,
    );
  });

  it("lets users change and delete only their own listings", async () => {
    const { ben, toolId } = await setup();
    await expect(ben.mutation(api.tools.update, { toolId, ...tool, name: "Mine now" })).rejects.toThrow(/own listings/);
    await expect(ben.mutation(api.tools.setPaused, { toolId, paused: true })).rejects.toThrow(/own listings/);
    await expect(ben.mutation(api.tools.remove, { toolId })).rejects.toThrow(/own listings/);
  });

  it("lets only the lender approve, decline and mark returned", async () => {
    const { ben, cat, toolId } = await setup();
    const loanId = await ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
    await expect(ben.mutation(api.loans.approve, { loanId })).rejects.toThrow(/Only the lender/);
    await expect(cat.mutation(api.loans.approve, { loanId })).rejects.toThrow(/your own loans/);
    await expect(cat.mutation(api.loans.decline, { loanId })).rejects.toThrow(/your own loans/);
    await expect(cat.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/your own loans/);
  });

  it("keeps admin functions for admins", async () => {
    const { ann, ben, ada, toolId } = await setup();
    await expect(ben.query(api.admin.allLoans, {})).rejects.toThrow(/Only admins/);
    await expect(ann.mutation(api.admin.removeListing, { toolId, reason: "spam" })).rejects.toThrow(/Only admins/);
    const benId = (await ben.query(api.users.me, {}))!.id;
    await expect(ann.mutation(api.admin.setTrustedLender, { userId: benId, trusted: true })).rejects.toThrow(
      /Only admins/,
    );

    await ada.mutation(api.admin.removeListing, { toolId, reason: "Unsafe tool" });
    expect(await ann.query(api.tools.mine, {})).toHaveLength(0);
    await ada.mutation(api.admin.setTrustedLender, { userId: benId, trusted: true });
    expect((await ben.query(api.users.me, {}))!.trustedLender).toBe(true);
    expect((await ada.query(api.admin.allLoans, {})).length).toBe(0);
  });

  it("never lets a user make themselves admin", async () => {
    const { ben } = await setup();
    // setRole is an internal function: clients can't call it, only the CLI with the admin key.
    expect((adminModule.setRole as unknown as { isInternal: boolean }).isInternal).toBe(true);
    expect((adminModule.setTrustedLender as unknown as { isPublic: boolean }).isPublic).toBe(true);
    expect((await ben.query(api.users.me, {}))!.isAdmin).toBe(false);
  });
});

describe("borrowing rules", () => {
  it("runs request -> approve -> returned, and auto-declines overlapping requests", async () => {
    const { t, ann, ben, cat, toolId } = await setup();
    const benLoan = await ben.mutation(api.loans.request, {
      toolId,
      startDate: day(1),
      endDate: day(2),
      message: "For shelves",
    });
    const catLoan = await cat.mutation(api.loans.request, { toolId, startDate: day(2), endDate: day(3) });

    // Pickup notes stay private until approval.
    expect((await ben.query(api.tools.get, { toolId }))!.pickupNotes).toBeNull();

    await ann.mutation(api.loans.approve, { loanId: benLoan });
    const cats = await cat.query(api.loans.myRequests, {});
    expect(cats.find((l) => l.id === catLoan)!.status).toBe("declined");
    expect((await ben.query(api.tools.get, { toolId }))!.pickupNotes).toBe(tool.pickupNotes);
    expect((await cat.query(api.tools.get, { toolId }))!.pickupNotes).toBeNull();

    await expect(cat.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(1) })).rejects.toThrow(
      /already booked/,
    );

    await ann.mutation(api.loans.markReturned, { loanId: benLoan, allGood: true });
    const me = (await ben.query(api.users.me, {}))!;
    expect(me.onTimeReturns).toBe(1);

    // Every state change queued a minimal webhook payload.
    const deliveries = await t.run((ctx) => ctx.db.query("deliveries").collect());
    expect(deliveries.map((d) => d.event).sort()).toEqual(
      ["loan.returned", "request.approved", "request.created", "request.created", "request.declined"].sort(),
    );
    for (const d of deliveries) {
      expect(d.body).not.toContain("Elm Street");
      expect(d.body).not.toContain("For shelves");
      expect(d.body).not.toContain("@");
      expect(new Set(deliveries.map((x) => x.idempotencyKey)).size).toBe(deliveries.length);
    }
  });

  it("enforces the lender's maximum days and blocks borrowing your own tool", async () => {
    const { ann, ben, toolId } = await setup();
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(5) })).rejects.toThrow(
      /up to 3 days/,
    );
    await expect(ann.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(1) })).rejects.toThrow(
      /your own tool/,
    );
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(-2), endDate: day(1) })).rejects.toThrow(
      /past/,
    );
    await expect(ben.mutation(api.loans.request, { toolId, startDate: "2026-02-30", endDate: day(1) })).rejects.toThrow(
      /valid dates/,
    );
  });

  it("refuses requests for paused tools", async () => {
    const { ann, ben, toolId } = await setup();
    await ann.mutation(api.tools.setPaused, { toolId, paused: true });
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(1) })).rejects.toThrow(
      /paused/,
    );
  });

  it("limits new members to one open request until their first on-time return", async () => {
    const { ann, ben, toolId } = await setup();
    const tent = await ann.mutation(api.tools.create, { ...tool, name: "Tent", category: "camping" });
    await ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(1) });
    await expect(ben.mutation(api.loans.request, { toolId: tent, startDate: day(1), endDate: day(1) })).rejects.toThrow(
      /one tool at a time/,
    );
  });

  it("files a report when a tool comes back with a problem", async () => {
    const { ann, ben, ada, toolId } = await setup();
    const loanId = await ben.mutation(api.loans.request, { toolId, startDate: day(0), endDate: day(1) });
    await ann.mutation(api.loans.approve, { loanId });
    await expect(ann.mutation(api.loans.markReturned, { loanId, allGood: false })).rejects.toThrow(/what's wrong/);
    await ann.mutation(api.loans.markReturned, { loanId, allGood: false, note: "Chuck is loose" });
    const reported = await ada.query(api.admin.allLoans, { onlyReported: true });
    expect(reported).toHaveLength(1);
    expect(reported[0].reports[0].note).toBe("Chuck is loose");
  });
});

describe("n8n endpoints", () => {
  async function overdueSetup() {
    const s = await setup();
    const loanId = await s.ben.mutation(api.loans.request, { toolId: s.toolId, startDate: day(0), endDate: day(1) });
    await s.ann.mutation(api.loans.approve, { loanId });
    // Make it overdue.
    await s.t.run((ctx) => ctx.db.patch(loanId, { startDate: day(-5), endDate: day(-2) }));
    return { ...s, loanId };
  }

  it("rejects unsigned or wrongly signed calls", async () => {
    const { t } = await overdueSetup();
    expect((await t.fetch("/n8n/overdue-loans", { method: "GET" })).status).toBe(401);
    const wrongPath = await signRequest(N8N_SECRET, { method: "GET", path: "/n8n/other", body: "" });
    expect((await t.fetch("/n8n/overdue-loans", { method: "GET", headers: wrongPath })).status).toBe(401);
    const wrongSecret = await signRequest("w".repeat(48), { method: "GET", path: "/n8n/overdue-loans", body: "" });
    expect((await t.fetch("/n8n/overdue-loans", { method: "GET", headers: wrongSecret })).status).toBe(401);
  });

  it("returns overdue loans with minimal fields, and write-backs are idempotent", async () => {
    const { t, loanId } = await overdueSetup();
    const h = await signRequest(N8N_SECRET, { method: "GET", path: "/n8n/overdue-loans", body: "" });
    const res = await t.fetch("/n8n/overdue-loans", { method: "GET", headers: h });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.loans).toHaveLength(1);
    const row = data.loans[0];
    expect(Object.keys(row).sort()).toEqual([
      "borrower",
      "daysOverdue",
      "dueDate",
      "idempotencyKey",
      "loanId",
      "reminderDate",
      "tool",
    ]);
    expect(Object.keys(row.borrower).sort()).toEqual(["firstName", "id"]);
    expect(row.daysOverdue).toBe(2);

    const post = async (status: "sent" | "failed", runId: string) => {
      const body = JSON.stringify({ loanId, reminderDate: row.reminderDate, status, runId });
      const headers = await signRequest(N8N_SECRET, { method: "POST", path: "/n8n/reminders", body });
      return t.fetch("/n8n/reminders", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body,
      });
    };
    expect((await post("failed", "run-1")).status).toBe(200);
    expect((await post("sent", "run-1-retry")).status).toBe(200);
    const dup = await post("sent", "run-1-retry");
    expect(await dup.json()).toMatchObject({ ok: true, duplicate: true });
    // A late "failed" never downgrades a "sent" reminder.
    await post("failed", "run-1-late");

    const reminders = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(reminders).toHaveLength(1);
    expect(reminders[0].status).toBe("sent");

    // Already reminded today: the next run skips it.
    const again = await t.fetch("/n8n/overdue-loans", {
      method: "GET",
      headers: await signRequest(N8N_SECRET, { method: "GET", path: "/n8n/overdue-loans", body: "" }),
    });
    expect((await again.json()).loans).toHaveLength(0);
  });

  it("validates write-back bodies", async () => {
    const { t } = await overdueSetup();
    const body = JSON.stringify({ loanId: "nope", reminderDate: day(0), status: "maybe", runId: "r" });
    const headers = await signRequest(N8N_SECRET, { method: "POST", path: "/n8n/reminders", body });
    expect((await t.fetch("/n8n/reminders", { method: "POST", headers, body })).status).toBe(400);
  });

  it("records each failed n8n execution once", async () => {
    const { t, ada } = await overdueSetup();
    const send = async () => {
      const body = JSON.stringify({
        workflow: "Overdue reminders",
        executionId: "42",
        node: "Fetch overdue loans",
        message: "timeout",
      });
      const headers = await signRequest(N8N_SECRET, { method: "POST", path: "/n8n/workflow-errors", body });
      return t.fetch("/n8n/workflow-errors", { method: "POST", headers, body });
    };
    await send();
    await send();
    const auto = await ada.query(api.admin.automation, {});
    expect(auto.errors).toHaveLength(1);
  });
});

describe("webhook deliveries to n8n", () => {
  it("retries with backoff, then marks failed so an admin can retry", async () => {
    const { t, ben, ada, toolId } = await setup();
    await ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(1) });
    const [d] = await t.run((ctx) => ctx.db.query("deliveries").collect());
    for (let i = 0; i < 4; i++) {
      await t.mutation(internal.deliveries.recordResult, { deliveryId: d._id, ok: false, error: "n8n answered 500" });
    }
    expect((await t.run((ctx) => ctx.db.get(d._id)))!.status).toBe("pending");
    await t.mutation(internal.deliveries.recordResult, { deliveryId: d._id, ok: false, error: "n8n answered 500" });
    const failed = (await t.run((ctx) => ctx.db.get(d._id)))!;
    expect(failed.status).toBe("failed");
    expect(failed.attempts).toBe(5);

    const auto = await ada.query(api.admin.automation, {});
    expect(auto.failed.map((f) => f.id)).toContain(d._id);
    await expect(ben.mutation(api.admin.retryDelivery, { deliveryId: d._id })).rejects.toThrow(/Only admins/);
    await ada.mutation(api.admin.retryDelivery, { deliveryId: d._id });
    expect((await t.run((ctx) => ctx.db.get(d._id)))!).toMatchObject({ status: "pending", attempts: 0 });

    // A success after that is final; a late failure can't undo it.
    await t.mutation(internal.deliveries.recordResult, { deliveryId: d._id, ok: true });
    await t.mutation(internal.deliveries.recordResult, { deliveryId: d._id, ok: false, error: "late" });
    expect((await t.run((ctx) => ctx.db.get(d._id)))!.status).toBe("delivered");
  });

  it("backs off 30s, 1m, 2m, 4m", async () => {
    const { backoffMs } = await import("./deliveries");
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([30_000, 60_000, 120_000, 240_000]);
  });
});

describe("location, distance and far requests", () => {
  // ZIP-area centres from data/geo/us.tsv
  const BROOKLYN = { country: "US" as const, lat: 40.69, lng: -73.99, label: "Brooklyn, NY 11201" };
  const MANHATTAN = { country: "US" as const, lat: 40.75, lng: -74, label: "New York, NY 10001" };
  const PRINCETON = { country: "US" as const, lat: 40.37, lng: -74.64, label: "Princeton, NJ 08540" };

  it("stores only a rounded area, never shows coordinates, and validates the country", async () => {
    const { ann, ben } = await setup();
    await ann.mutation(api.users.setLocation, { ...BROOKLYN, lat: 40.694321, lng: -73.98765 });
    const me = (await ann.query(api.users.me, {}))!;
    expect(me.location).toEqual({ label: "Brooklyn, NY 11201", country: "US" });
    expect(me.units).toBe("mi");
    expect(JSON.stringify(me)).not.toMatch(/40\.69|73\.9/);

    await expect(ben.mutation(api.users.setLocation, { ...BROOKLYN, country: "GB" })).rejects.toThrow(/doesn't look right/);
    await ben.mutation(api.users.setLocation, { country: "CA", lat: 43.64, lng: -79.4, label: "Toronto, ON M5V" });
    expect((await ben.query(api.users.me, {}))!.units).toBe("km");
    await ben.mutation(api.users.setUnits, { units: "mi" });
    expect((await ben.query(api.users.me, {}))!.units).toBe("mi");
  });

  it("shows a rounded distance between neighbors, and none when an area is missing", async () => {
    const { ann, ben, toolId } = await setup();
    let row = (await ben.query(api.tools.list, {})).find((r) => r.id === toolId)!;
    expect(row.approxKm).toBeNull();
    expect(row.far).toBe(false);

    await ann.mutation(api.users.setLocation, BROOKLYN);
    await ben.mutation(api.users.setLocation, MANHATTAN);
    row = (await ben.query(api.tools.list, {})).find((r) => r.id === toolId)!;
    expect(row.approxKm).toBe(7); // about 6.7 km, rounded
    expect(row.far).toBe(false);
    expect(typeof row.listedAt).toBe("number");
  });

  it("asks a borrower to add an area first when the lender has one", async () => {
    const { ann, ben, toolId } = await setup();
    await ann.mutation(api.users.setLocation, BROOKLYN);
    expect((await ben.query(api.tools.get, { toolId }))!.needsLocation).toBe(true);
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })).rejects.toThrow(
      /ZIP or postcode/,
    );
  });

  it("far requests need 3 on-time returns, no open reports, and 3 days at most", async () => {
    const { t, ann, ben, cat, toolId } = await setup();
    await ann.mutation(api.users.setLocation, PRINCETON);
    await ben.mutation(api.users.setLocation, MANHATTAN);
    await cat.mutation(api.users.setLocation, BROOKLYN);

    const view = (await ben.query(api.tools.get, { toolId }))!;
    expect(view.far).toBe(true);
    expect(view.approxKm).toBe(70);
    expect(view.farMissing[0]).toMatch(/3 on-time returns \(you have 0\)/);
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })).rejects.toThrow(
      /far from you/,
    );

    const benId = (await ben.query(api.users.me, {}))!.id;
    await t.run((ctx) => ctx.db.patch(benId, { onTimeReturns: 3 }));
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(4) })).rejects.toThrow(
      /up to 3 days/,
    );
    const loanId = await ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(3) });
    const incoming = await ann.query(api.loans.incoming, {});
    expect(incoming.find((l) => l.id === loanId)).toMatchObject({ approxKm: 70, far: true });

    // An open problem report about one of Ben's loans blocks far requests until an admin resolves it.
    const toolB = await ann.mutation(api.tools.create, { ...tool, name: "Ladder" });
    const catId = (await cat.query(api.users.me, {}))!.id;
    await t.run(async (ctx) => {
      const past = await ctx.db.insert("loans", {
        toolId: toolB, lenderId: (await ctx.db.get(toolB))!.ownerId, borrowerId: benId,
        startDate: day(-5), endDate: day(-3), status: "returned",
      });
      await ctx.db.insert("reports", { loanId: past, reporterId: catId, kind: "damage", note: "Cracked", status: "open" });
    });
    await ben.mutation(api.loans.cancel, { loanId });
    await expect(ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })).rejects.toThrow(
      /no open problem reports/,
    );
  });

  it("nearby requests have no extra rules", async () => {
    const { ann, ben, toolId } = await setup();
    await ann.mutation(api.users.setLocation, BROOKLYN);
    await ben.mutation(api.users.setLocation, MANHATTAN);
    const loanId = await ben.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(3) });
    expect((await ann.query(api.loans.incoming, {})).find((l) => l.id === loanId)).toMatchObject({ far: false });
  });
});

describe("demo data", () => {
  it("seeds NYC-area neighbors with locations and backdated listings, and is safe to run twice", async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(internal.seed.run, {})).toEqual({ seeded: true, toolsAdded: 13 });
    expect(await t.mutation(internal.seed.run, {})).toEqual({ seeded: false, toolsAdded: 0 });
    const pub = await t.query(api.tools.publicList, {});
    expect(pub.total).toBe(13);
    expect(pub.tools[0].name).toBe("Pressure washer"); // newest first
    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users.every((u) => u.location && u.location.country === "US")).toBe(true);
  });
});
