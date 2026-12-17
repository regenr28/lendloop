import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { Loading } from "@/components/ui";

// Signed-in screens are live (Convex subscriptions), so they stream in after a static loading shell.
export default function SignedInLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <main className="a-main" style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 20px" }}>
          <Loading />
        </main>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
