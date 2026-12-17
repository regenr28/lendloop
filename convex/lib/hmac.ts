/**
 * HMAC-SHA256 request signing, shared by Convex -> n8n and n8n -> Convex.
 *
 * Signed string: v1.{timestamp}.{requestId}.{METHOD}.{path}.{rawBody}
 * Headers:       X-LendLoop-Timestamp, X-LendLoop-Request-Id, X-LendLoop-Signature: v1=<hex>
 *
 * Binding method and path stops a signature for one endpoint being replayed on another.
 * The 5-minute timestamp window limits replays, and every write it can trigger is idempotent,
 * so replaying a captured request inside the window changes nothing.
 * Uses Web Crypto only, so it runs in the Convex runtime, Node and n8n alike.
 */
export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const REQUEST_ID_HEADER = "x-lendloop-request-id";
export const MAX_SKEW_MS = 5 * 60 * 1000;

const enc = new TextEncoder();

export function canonicalString(p: {
  timestamp: string;
  requestId: string;
  method: string;
  path: string;
  body: string;
}): string {
  return `v1.${p.timestamp}.${p.requestId}.${p.method.toUpperCase()}.${p.path}.${p.body}`;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison of two hex strings. */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signRequest(
  secret: string,
  p: { method: string; path: string; body: string; now?: number; requestId?: string },
): Promise<Record<string, string>> {
  if (!secret || secret.length < 32) throw new Error("Signing secret missing or too short");
  const timestamp = String(p.now ?? Date.now());
  const requestId = p.requestId ?? crypto.randomUUID();
  const sig = await hmacHex(secret, canonicalString({ timestamp, requestId, ...p }));
  return {
    [TIMESTAMP_HEADER]: timestamp,
    [REQUEST_ID_HEADER]: requestId,
    [SIGNATURE_HEADER]: `v1=${sig}`,
  };
}

export type VerifyResult =
  | { ok: true; requestId: string; timestamp: number }
  | { ok: false; reason: "missing_headers" | "bad_timestamp" | "stale" | "bad_signature" | "no_secret" };

export async function verifyRequest(
  secret: string | undefined,
  p: {
    method: string;
    path: string;
    body: string;
    headers: { get(name: string): string | null };
    now?: number;
  },
): Promise<VerifyResult> {
  if (!secret || secret.length < 32) return { ok: false, reason: "no_secret" };
  const timestamp = p.headers.get(TIMESTAMP_HEADER);
  const requestId = p.headers.get(REQUEST_ID_HEADER);
  const header = p.headers.get(SIGNATURE_HEADER);
  if (!timestamp || !requestId || !header?.startsWith("v1=")) {
    return { ok: false, reason: "missing_headers" };
  }
  if (!/^\d{10,16}$/.test(timestamp) || requestId.length > 100) {
    return { ok: false, reason: "bad_timestamp" };
  }
  const ts = Number(timestamp);
  if (Math.abs((p.now ?? Date.now()) - ts) > MAX_SKEW_MS) return { ok: false, reason: "stale" };
  const expected = await hmacHex(
    secret,
    canonicalString({ timestamp, requestId, method: p.method, path: p.path, body: p.body }),
  );
  if (!timingSafeEqualHex(expected, header.slice(3))) return { ok: false, reason: "bad_signature" };
  return { ok: true, requestId, timestamp: ts };
}
