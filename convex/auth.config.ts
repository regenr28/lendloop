import type { AuthConfig } from "convex/server";

// Convex verifies Clerk-issued tokens against this issuer. The Clerk Convex integration adds
// aud: "convex" to the session token (older setups use a JWT template named "convex"; both work).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
