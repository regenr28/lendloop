"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { ToolForm } from "@/components/ToolForm";
import { PageTitle } from "@/components/ui";

export default function NewListingPage() {
  const router = useRouter();
  const create = useMutation(api.tools.create);
  return (
    <>
      <p style={{ margin: "0 0 18px" }}><Link className="p-link" href="/listings">← My listings</Link></p>
      <PageTitle title="List a tool" intro="Takes about a minute. You approve every request." />
      <ToolForm
        submitLabel="List this tool"
        onSubmit={async (t) => {
          await create(t);
          router.push("/listings?added=1");
        }}
      />
    </>
  );
}
