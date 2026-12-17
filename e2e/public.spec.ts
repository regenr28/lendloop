import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public page shows the tagline and a sign-in button", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Borrow what you need. Lend what you don't.");
  await expect(page.getByRole("button", { name: "Sign in to lend or borrow" }).first()).toBeVisible();
});

test("public page has no serious accessibility problems", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle").catch(() => {});
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
});

test("signed-in pages are not served to visitors", async ({ request }) => {
  for (const path of ["/tools", "/listings", "/requests", "/incoming", "/admin"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).not.toBe(200);
  }
  const lookup = await request.post("/api/geo/lookup", { data: { country: "US", postcode: "10001" }, maxRedirects: 0 });
  expect(lookup.status(), "postcode lookup").not.toBe(200);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBeTruthy();
  expect(h["x-powered-by"]).toBeUndefined();
});
