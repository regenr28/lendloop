import { expect, test, type Page } from "@playwright/test";
import { BORROWER, LENDER } from "./people";
import { isoDay, setArea, signedIn, tidyUp } from "./helpers";

// Every step of each feature, in order, as two real people in two browsers.
test.describe.configure({ mode: "serial" });

let lender: Page;
let borrower: Page;
const toolName = `E2E ladder ${Date.now().toString(36)}`;

test.beforeAll(async ({ browser }) => {
  lender = await signedIn(browser, LENDER.email);
  borrower = await signedIn(browser, BORROWER.email);
  await tidyUp(lender, borrower);
});

test.afterAll(async () => {
  // Remove the test listing so staging doesn't fill up.
  await lender.goto("/listings");
  const card = lender.locator("li.a-card", { hasText: toolName });
  if (await card.isVisible().catch(() => false)) {
    lender.once("dialog", (d) => void d.accept());
    await card.getByRole("button", { name: /delete/i }).click();
    await expect(card).toBeHidden();
  }
});

test("lender sets an area and lists a tool", async () => {
  await setArea(lender, "/listings", "11201");
  await lender.goto("/listings/new");
  await lender.getByLabel("Tool name").fill(toolName);
  await lender.getByLabel("Category").selectOption("home_diy");
  await lender.getByLabel("Condition").selectOption("good");
  await lender.getByLabel("Short description").fill("Six-step ladder used by the automated journey tests.");
  await lender.getByLabel("Longest loan (days)").fill("3");
  await lender.getByLabel(/Pickup details/).fill("E2E pickup note: side gate");
  await lender.getByRole("button", { name: "List this tool" }).click();
  await expect(lender).toHaveURL(/\/listings/);
  await expect(lender.locator("li.a-card", { hasText: toolName })).toBeVisible();
});

test("borrower sees the tool with its distance and listing date, but not the pickup note", async () => {
  await setArea(borrower, "/tools", "10001");
  await borrower.getByLabel("Sort").selectOption("newest");
  const card = borrower.getByRole("link", { name: new RegExp(`^${toolName}`) });
  await expect(card).toBeVisible();
  await expect(card).toContainText("About 4 mi");
  await expect(card).toContainText("Listed today");

  await borrower.getByLabel("Distance").selectOption("5");
  await expect(card).toBeVisible();
  await borrower.getByLabel("Distance").selectOption("1");
  await expect(card).toBeHidden();
  await borrower.getByLabel("Distance").selectOption("");

  await card.click();
  await expect(borrower.getByRole("heading", { name: toolName })).toBeVisible();
  await expect(borrower.getByText("E2E pickup note")).toBeHidden();
  await expect(borrower.getByText(/shared with you only after the lender approves/)).toBeVisible();
});

test("borrower asks to borrow it", async () => {
  await borrower.getByLabel("From").fill(isoDay(1));
  await borrower.getByLabel("Until").fill(isoDay(2));
  await borrower.getByLabel(/Message to/).fill("For hanging a shelf, thanks!");
  await borrower.getByRole("button", { name: "Send request" }).click();
  await expect(borrower).toHaveURL(/\/requests\?sent=1/);
  await expect(borrower.getByText("Request sent.")).toBeVisible();
  await expect(borrower.locator("li.a-card", { hasText: toolName })).toContainText("Waiting for answer");
});

test("lender approves, and only then the borrower sees the pickup note", async () => {
  await lender.goto("/incoming");
  const card = lender.locator("li.a-card", { hasText: toolName });
  await expect(card).toContainText(`${BORROWER.firstName} wants your ${toolName}`);
  await expect(card).toContainText("About 4 mi away");
  await expect(card).toContainText("For hanging a shelf");
  await card.getByRole("button", { name: "Approve" }).click();

  await borrower.goto("/requests");
  const mine = borrower.locator("li.a-card", { hasText: toolName });
  await expect(mine).toContainText("Approved");
  await expect(mine).toContainText("E2E pickup note: side gate");
});

test("lender hands it over and marks it returned on time", async () => {
  await lender.goto("/incoming");
  const card = lender.locator("li.a-card", { hasText: toolName }).first();
  await card.getByRole("button", { name: "I handed it over" }).click();
  await lender.locator("li.a-card", { hasText: toolName }).first().getByRole("button", { name: "It's back, all good" }).click();
  await expect(lender.locator("li.a-card", { hasText: toolName }).first()).toContainText("Returned");

  await borrower.goto("/requests");
  await expect(borrower.locator("li.a-card", { hasText: toolName }).first()).toContainText("Returned");
});

test("declined and cancelled requests end cleanly", async () => {
  // Cancelled by the borrower
  await borrower.goto("/tools");
  await borrower.getByRole("link", { name: new RegExp(`^${toolName}`) }).click();
  await borrower.getByLabel("From").fill(isoDay(4));
  await borrower.getByLabel("Until").fill(isoDay(5));
  await borrower.getByRole("button", { name: "Send request" }).click();
  await expect(borrower).toHaveURL(/\/requests/);
  await borrower.locator("li.a-card", { hasText: toolName }).first().getByRole("button", { name: "Cancel request" }).click();
  await expect(borrower.locator("li.a-card", { hasText: toolName }).first()).toContainText("Cancelled");

  // Declined by the lender
  await borrower.goto("/tools");
  await borrower.getByRole("link", { name: new RegExp(`^${toolName}`) }).click();
  await borrower.getByLabel("From").fill(isoDay(6));
  await borrower.getByLabel("Until").fill(isoDay(7));
  await borrower.getByRole("button", { name: "Send request" }).click();
  await lender.goto("/incoming");
  await lender.locator("li.a-card", { hasText: toolName }).first().getByRole("button", { name: "Decline" }).click();
  await borrower.goto("/requests");
  await expect(borrower.locator("li.a-card", { hasText: toolName }).first()).toContainText("Declined");
});

test("far tools show the warning and the extra rules", async () => {
  // Tom's hammock is a demo listing in Princeton, about 45 mi from ZIP 10001.
  await borrower.goto("/tools");
  await borrower.getByLabel("Sort").selectOption("nearest");
  const far = borrower.getByRole("link", { name: /^Camping hammock/ });
  await expect(far).toContainText("Far away");
  await far.click();
  await expect(borrower.getByText(/Far away, about 45 mi/)).toBeVisible();
  // A borrower with fewer than 3 on-time returns is told what's missing; one with enough gets at most 3 days.
  const blocked = borrower.getByText(/You can't ask for this one yet/);
  if (await blocked.isVisible().catch(() => false)) {
    await expect(borrower.getByRole("button", { name: "Send request" })).toBeDisabled();
  } else {
    await borrower.getByLabel("From").fill(isoDay(1));
    await expect(borrower.getByLabel("Until")).toHaveAttribute("max", isoDay(3));
  }
});

test("a neighbor who isn't an admin can't open Admin", async () => {
  await expect(borrower.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await borrower.goto("/admin");
  await expect(borrower.getByRole("heading", { name: "Admins only" })).toBeVisible();
});
