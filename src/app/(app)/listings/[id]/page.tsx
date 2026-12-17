"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ToolForm } from "@/components/ToolForm";
import { Loading, PageTitle } from "@/components/ui";

export default function EditListingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const mine = useQuery(api.tools.mine, {});
  const update = useMutation(api.tools.update);
  if (mine === undefined) return <Loading rows={1} />;
  const tool = mine.find((t) => t.id === id);
  if (!tool) return <p className="a-error">This listing isn&apos;t yours or no longer exists.</p>;
  return (
    <>
      <p style={{ margin: "0 0 18px" }}><Link className="p-link" href="/listings">← My listings</Link></p>
      <PageTitle title={`Edit ${tool.name}`} />
      <ToolForm
        submitLabel="Save changes"
        initial={{
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          maxDays: tool.maxDays,
          includedItems: tool.includedItems ?? "",
          pickupNotes: tool.pickupNotes ?? "",
        }}
        onSubmit={async (t) => {
          await update({ toolId: id as Id<"tools">, ...t });
          router.push("/listings");
        }}
      />
    </>
  );
}
