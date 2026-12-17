"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Logo } from "./Logo";

/** Creates the Convex user row on first visit, then renders the app. */
function useEnsureUser() {
  const { isAuthenticated } = useConvexAuth();
  const ensure = useMutation(api.users.ensure);
  useEffect(() => {
    if (isAuthenticated) void ensure({});
  }, [isAuthenticated, ensure]);
}

export function AppShell({ children }: { children: ReactNode }) {
  useEnsureUser();
  const path = usePathname();
  const me = useQuery(api.users.me, {});
  const incoming = useQuery(api.loans.incoming, me ? {} : "skip");
  const waiting = incoming?.filter((l) => l.status === "requested").length ?? 0;

  const links = [
    { href: "/tools", label: "All tools" },
    { href: "/listings", label: "My listings" },
    { href: "/requests", label: "My requests" },
    { href: "/incoming", label: "Incoming requests", badge: waiting },
    ...(me?.isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  return (
    <div className="p-root">
      <a href="#main" className="p-btn p-btn-solid" style={{ position: "absolute", left: -9999 }} onFocus={(e) => (e.currentTarget.style.left = "12px")} onBlur={(e) => (e.currentTarget.style.left = "-9999px")}>
        Skip to content
      </a>
      <header className="a-head">
        <div className="p-wrap a-head-in">
          <Link href="/" className="p-brand" aria-label="LendLoop home">
            <Logo size={32} />
            <span className="p-h" style={{ fontSize: 21 }}>LendLoop</span>
          </Link>
          <nav className="a-nav" aria-label="Main">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined}>
                {l.label}
                {l.badge ? (
                  <span className="a-badge" aria-label={`${l.badge} waiting`}>
                    {l.badge}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
          <UserButton />
        </div>
      </header>
      <main id="main" className="p-wrap a-main">
        {me ? children : <div className="a-skel" aria-label="Setting up your account" />}
      </main>
    </div>
  );
}
