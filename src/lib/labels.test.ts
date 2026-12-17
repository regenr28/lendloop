import { describe, expect, it } from "vitest";
import { listedAgo } from "./labels";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 9, 12);

describe("listedAgo", () => {
  it("reads naturally at every age", () => {
    expect(listedAgo(now - 3 * 3600_000, now)).toBe("Listed today");
    expect(listedAgo(now - DAY, now)).toBe("Listed yesterday");
    expect(listedAgo(now - 3 * DAY, now)).toBe("Listed 3 days ago");
    expect(listedAgo(now - 20 * DAY, now)).toBe("Listed 2 weeks ago");
    expect(listedAgo(now - 95 * DAY, now)).toBe("Listed 3 months ago");
    expect(listedAgo(now - 400 * DAY, now)).toBe("Listed over a year ago");
  });
});
