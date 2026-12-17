export const CATEGORY_LABEL = {
  power_tools: "Power tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  home_diy: "Home & DIY",
  cleaning: "Cleaning",
  other: "Other",
} as const;
export type Category = keyof typeof CATEGORY_LABEL;
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];

export const CONDITION_LABEL = {
  like_new: "Like new",
  good: "Good",
  fair: "Fair, works fine",
  worn: "Worn, still works",
} as const;
export type Condition = keyof typeof CONDITION_LABEL;
export const CONDITIONS = Object.keys(CONDITION_LABEL) as Condition[];

export const STATUS_LABEL: Record<string, string> = {
  requested: "Waiting for answer",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  expired: "Expired",
  returned: "Returned",
};

export const AVAILABILITY_LABEL = { available: "Available", on_loan: "On loan", paused: "Paused" } as const;

/** Photo for well-known sample tools; other tools show their category icon. */
const PHOTOS: [RegExp, string][] = [
  [/drill/i, "/images/tools/drill.webp"],
  [/hedge|trimmer/i, "/images/tools/trimmer.webp"],
  [/mixer/i, "/images/tools/mixer.webp"],
  [/tent/i, "/images/tools/tent.webp"],
  [/saw/i, "/images/tools/saw.webp"],
  [/pressure|washer/i, "/images/tools/washer.webp"],
  [/stove/i, "/images/tools/stove.webp"],
  [/ladder/i, "/images/tools/ladder.webp"],
];
export function toolPhoto(name: string): string | null {
  return PHOTOS.find(([re]) => re.test(name))?.[1] ?? null;
}

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function formatRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `${formatDate(start)} to ${formatDate(end)}`;
}

export function memberSince(ms: number | null): string {
  if (!ms) return "";
  return new Date(ms).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function timeAgo(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

/** Local "YYYY-MM-DD" for date inputs. */
export function localIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "Listed today", "Listed 3 days ago", "Listed 2 weeks ago", "Listed 4 months ago". */
export function listedAgo(ms: number, now = Date.now()): string {
  const days = Math.floor((now - ms) / 86_400_000);
  if (days <= 0) return "Listed today";
  if (days === 1) return "Listed yesterday";
  if (days < 14) return `Listed ${days} days ago`;
  if (days < 60) return `Listed ${Math.floor(days / 7)} weeks ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `Listed ${months} months ago`;
  return "Listed over a year ago";
}

/** Full date for a tooltip and the <time> element, e.g. "December 6, 2026". */
export function fullDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}
