"use client";

import Link from "next/link";
import { SignInButton, useAuth } from "@clerk/nextjs";

/** "Sign in to lend or borrow" for visitors; a way back into the app for signed-in people. */
export function AuthCta({ variant = "solid", compact = false }: { variant?: "solid" | "line" | "white"; compact?: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const cls = `p-btn ${variant === "solid" ? "p-btn-solid" : variant === "white" ? "p-btn-white" : "p-btn-line"}`;
  if (isLoaded && isSignedIn) {
    return (
      <Link href="/tools" className={cls}>
        {compact ? "Open LendLoop" : "Go to your tools"}
      </Link>
    );
  }
  return (
    <SignInButton mode="modal" forceRedirectUrl="/tools">
      <button type="button" className={cls}>
        {compact ? "Sign in" : "Sign in to lend or borrow"}
      </button>
    </SignInButton>
  );
}
