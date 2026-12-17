import { createClerkClient } from "@clerk/backend";
import { clerkSetup } from "@clerk/testing/playwright";
import { BORROWER, LENDER } from "./people";

/** Gets a Clerk testing token and makes sure both test neighbors exist. */
export default async function globalSetup() {
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!publishableKey?.startsWith("pk_test_") || !secretKey?.startsWith("sk_test_")) {
    throw new Error("Journeys need the Clerk Development keys (pk_test_ / sk_test_), never production keys.");
  }
  await clerkSetup({ publishableKey });
  const clerkClient = createClerkClient({ secretKey });
  for (const p of [LENDER, BORROWER]) {
    const found = await clerkClient.users.getUserList({ emailAddress: [p.email] });
    if (found.data.length === 0) {
      await clerkClient.users.createUser({ emailAddress: [p.email], firstName: p.firstName, skipPasswordRequirement: true });
    }
  }
}
