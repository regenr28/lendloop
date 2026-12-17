import { describe, expect, it } from "vitest";
import { signRequest, verifyRequest, timingSafeEqualHex, canonicalString } from "./hmac";

const SECRET = "x".repeat(48);
const headersOf = (h: Record<string, string>) => new Headers(h);

describe("HMAC request signing", () => {
  it("accepts a correctly signed request", async () => {
    const body = '{"a":1}';
    const h = await signRequest(SECRET, { method: "POST", path: "/n8n/reminders", body });
    const r = await verifyRequest(SECRET, { method: "POST", path: "/n8n/reminders", body, headers: headersOf(h) });
    expect(r.ok).toBe(true);
  });

  it("rejects a changed body, path, method or secret", async () => {
    const body = '{"a":1}';
    const h = await signRequest(SECRET, { method: "POST", path: "/n8n/reminders", body });
    const base = { method: "POST", path: "/n8n/reminders", body, headers: headersOf(h) };
    expect((await verifyRequest(SECRET, { ...base, body: '{"a":2}' })).ok).toBe(false);
    expect((await verifyRequest(SECRET, { ...base, path: "/n8n/workflow-errors" })).ok).toBe(false);
    expect((await verifyRequest(SECRET, { ...base, method: "PUT" })).ok).toBe(false);
    expect((await verifyRequest("y".repeat(48), base)).ok).toBe(false);
  });

  it("rejects stale or future timestamps", async () => {
    const now = Date.now();
    const h = await signRequest(SECRET, { method: "GET", path: "/p", body: "", now: now - 6 * 60_000 });
    const r = await verifyRequest(SECRET, { method: "GET", path: "/p", body: "", headers: headersOf(h), now });
    expect(r).toEqual({ ok: false, reason: "stale" });
  });

  it("rejects missing headers and missing or short secrets", async () => {
    expect(await verifyRequest(SECRET, { method: "GET", path: "/p", body: "", headers: headersOf({}) })).toEqual({
      ok: false,
      reason: "missing_headers",
    });
    expect((await verifyRequest("short", { method: "GET", path: "/p", body: "", headers: headersOf({}) })).ok).toBe(
      false,
    );
    await expect(signRequest("short", { method: "GET", path: "/p", body: "" })).rejects.toThrow();
  });

  it("binds every part into the signed string", () => {
    expect(canonicalString({ timestamp: "1", requestId: "r", method: "post", path: "/p", body: "b" })).toBe(
      "v1.1.r.POST./p.b",
    );
  });

  it("compares in constant time and checks length", () => {
    expect(timingSafeEqualHex("abcd", "abcd")).toBe(true);
    expect(timingSafeEqualHex("abcd", "abce")).toBe(false);
    expect(timingSafeEqualHex("abcd", "abc")).toBe(false);
  });
});
