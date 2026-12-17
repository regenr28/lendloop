import { fail } from "./auth";

// Strip control characters (keep newlines and tabs), normalise whitespace at the ends.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(
  value: string | undefined,
  field: string,
  opts: { min?: number; max: number; optional?: boolean },
): string | undefined {
  const v = (value ?? "").replace(CONTROL, "").trim();
  if (!v) {
    if (opts.optional) return undefined;
    fail(`Please add a ${field}.`);
  }
  if (opts.min && v.length < opts.min) fail(`The ${field} is too short.`);
  if (v.length > opts.max) fail(`The ${field} can be at most ${opts.max} characters.`);
  return v;
}

export function cleanRequired(value: string, field: string, max: number, min = 1): string {
  return cleanText(value, field, { max, min })!;
}

export function intInRange(n: number, field: string, min: number, max: number): number {
  if (!Number.isInteger(n) || n < min || n > max) fail(`${field} must be between ${min} and ${max}.`);
  return n;
}
