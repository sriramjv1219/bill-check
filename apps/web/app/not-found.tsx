import Link from "next/link";
import { wording } from "@bill-check/core";
import { Notice } from "@/components/notice";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  const { heading, back } = wording.notFound;
  return (
    <Notice heading={heading}>
      <Link href="/" className={cn(buttonVariants({ size: "touch" }))}>
        {back}
      </Link>
    </Notice>
  );
}
