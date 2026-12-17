import { describe, expect, it } from "vitest";
import {
  approxKm,
  defaultUnits,
  formatDistance,
  haversineKm,
  inCountry,
  isFar,
  parsePostcode,
  radiusKm,
  roundCoord,
} from "./geo";

describe("geo helpers", () => {
  it("rounds coordinates to 0.01 (about 1 km)", () => {
    expect(roundCoord(40.694321)).toBe(40.69);
    expect(roundCoord(-73.98765)).toBe(-73.99);
  });

  it("measures distance between area centres", () => {
    const km = haversineKm({ lat: 40.75, lng: -74 }, { lat: 40.69, lng: -73.99 });
    expect(km).toBeGreaterThan(6.5);
    expect(km).toBeLessThan(7);
  });

  it("only ever exposes a coarse distance", () => {
    expect(approxKm(0.3)).toBe(0.5);
    expect(approxKm(6.7)).toBe(7);
    expect(approxKm(12.4)).toBe(10);
    expect(approxKm(68.6)).toBe(70);
  });

  it("formats in miles or km, and picks units by country", () => {
    expect(formatDistance(0.5, "km")).toBe("Under 1 km");
    expect(formatDistance(0.5, "mi")).toBe("Under 1 mi");
    expect(formatDistance(7, "mi")).toBe("About 4 mi");
    expect(formatDistance(70, "km")).toBe("About 70 km");
    expect(formatDistance(70, "mi")).toBe("About 45 mi");
    expect(defaultUnits("US")).toBe("mi");
    expect(defaultUnits("GB")).toBe("mi");
    expect(defaultUnits("CA")).toBe("km");
    expect(defaultUnits(null)).toBe("mi");
    expect(radiusKm(50, "mi")).toBeCloseTo(80.47, 1);
  });

  it("treats 50 km or more as far", () => {
    expect(isFar(45)).toBe(false);
    expect(isFar(50)).toBe(true);
    expect(isFar(null)).toBe(false);
  });

  it("normalizes postcodes per country and rejects the wrong shape", () => {
    expect(parsePostcode("US", "10001")).toBe("10001");
    expect(parsePostcode("US", "10001-1234")).toBe("10001");
    expect(parsePostcode("US", "1000")).toBeNull();
    expect(parsePostcode("GB", "sw1a 1aa")).toBe("SW1A");
    expect(parsePostcode("GB", "M1")).toBe("M1");
    expect(parsePostcode("GB", "EC1A1BB")).toBe("EC1A");
    expect(parsePostcode("GB", "10001")).toBeNull();
    expect(parsePostcode("CA", "m5v 2t6")).toBe("M5V");
    expect(parsePostcode("CA", "M5V")).toBe("M5V");
    expect(parsePostcode("CA", "W1A")).toBeNull(); // no Canadian FSA starts with W
  });

  it("checks coordinates fall in the chosen country", () => {
    expect(inCountry("US", 40.75, -74)).toBe(true);
    expect(inCountry("GB", 40.75, -74)).toBe(false);
    expect(inCountry("CA", 43.64, -79.4)).toBe(true);
  });
});
