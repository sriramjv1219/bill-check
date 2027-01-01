import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { savingWords } from "@bill-check/core/saving-words";
import { DeleteCopy } from "@/components/check/delete-copy";

export const metadata: Metadata = { title: savingWords.delete.open };

export default function DeletePage() {
  // F7 Q4: assumed. There is nothing to delete where nothing can be saved.
  if (process.env.SAVING !== "on") notFound();
  return <DeleteCopy />;
}
