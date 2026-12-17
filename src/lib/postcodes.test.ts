// @vitest-environment node
import { describe, expect, it } from "vitest";
import { findPostcode, nearestArea } from "./postcodes";

describe("postal-area lookup", () => {
  it("finds US ZIPs, UK districts and Canadian FSAs", async () => {
    expect(await findPostcode("US", "10001")).toMatchObject({ label: "New York, NY 10001", lat: 40.75, lng: -74 });
    expect(await findPostcode("GB", "SW1A 1AA")).toMatchObject({ country: "GB", label: "London SW1A" });
    expect(await findPostcode("CA", "M5V 2T6")).toMatchObject({ country: "CA", label: "Toronto, ON M5V" });
    expect(await findPostcode("US", "00000")).toBeNull();
    expect(await findPostcode("US", "hello")).toBeNull();
  });

  it("turns a rough position into the nearest area centre, never the position itself", async () => {
    const a = await nearestArea(40.7484, -73.9857); // near the Empire State Building
    expect(a?.country).toBe("US");
    expect(a?.label).toMatch(/New York, NY 100\d\d/);
    expect(await nearestArea(0, 0)).toBeNull(); // middle of the ocean
  });
});
