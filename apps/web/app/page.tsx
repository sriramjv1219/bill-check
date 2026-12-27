import Link from "next/link";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Start() {
  const { heading, intro, points, limitsHeading, limits, begin } =
    wording.start;
  return (
    <Screen
      heading={heading}
      actions={
        <Link href="/check" className={cn(buttonVariants({ size: "touch" }))}>
          {begin}
        </Link>
      }
    >
      <p>{intro}</p>
      <ul className="grid list-disc gap-1.5 pl-5">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <section className="rounded-lg bg-muted px-4 py-3">
        <h2 className="font-semibold">{limitsHeading}</h2>
        <p>{limits}</p>
      </section>
    </Screen>
  );
}
