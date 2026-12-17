import { expect, type Browser, type Page } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";

/** A fresh browser for one person, signed in with a Clerk testing ticket (no password, no email). */
export async function signedIn(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: email });
  await page.goto("/tools");
  await expect(page.getByRole("heading", { name: "All tools" })).toBeVisible();
  return page;
}

/** Sets the person's area through the real form, if it isn't already that area. */
export async function setArea(page: Page, path: "/tools" | "/listings", zip: string) {
  await page.goto(path);
  const bar = page.locator(".loc-bar");
  if (await bar.getByText(zip).isVisible().catch(() => false)) return;
  if (await bar.isVisible().catch(() => false)) await bar.getByRole("button", { name: "Change" }).click();
  await page.getByLabel("Country").selectOption("US");
  await page.getByLabel("Your ZIP code").fill(zip);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".loc-bar").getByText(zip)).toBeVisible();
}

/** Clears anything a previous, interrupted run left open, so every run starts the same way. */
export async function tidyUp(lender: Page, borrower: Page) {
  await borrower.goto("/requests");
  for (let i = 0; i < 10; i++) {
    const cancel = borrower.getByRole("button", { name: "Cancel request" }).first();
    if (!(await cancel.isVisible().catch(() => false))) break;
    await cancel.click();
    await borrower.waitForTimeout(500);
  }
  await lender.goto("/incoming");
  for (let i = 0; i < 10; i++) {
    const handed = lender.getByRole("button", { name: "I handed it over" }).first();
    const back = lender.getByRole("button", { name: "It's back, all good" }).first();
    const decline = lender.getByRole("button", { name: "Decline" }).first();
    if (await back.isVisible().catch(() => false)) await back.click();
    else if (await handed.isVisible().catch(() => false)) await handed.click();
    else if (await decline.isVisible().catch(() => false)) await decline.click();
    else break;
    await lender.waitForTimeout(500);
  }
}

/** ISO date n days from today, in the browser's time zone (as the date inputs use). */
export function isoDay(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
