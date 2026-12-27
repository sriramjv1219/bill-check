import { wording } from "@bill-check/core";
import { Begin } from "@/components/check/begin";
import { Notice } from "@/components/check/notice";
import { Screen } from "@/components/screen";

export default function Start() {
  const { heading, intro, points, limitsHeading, limits } = wording.start;
  return (
    <Screen heading={heading} actions={<Begin />}>
      <Notice />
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
