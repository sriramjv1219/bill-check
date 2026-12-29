import { Fragment } from "react";
import { withTerms } from "@bill-check/core";
import { Term } from "./term";

/** Text from the bill or a sentence of ours. A billing word in it can be tapped. */
export function Explained({ text }: { text: string }) {
  return withTerms(text).map((part, i) => (
    <Fragment key={i}>
      {typeof part === "string" ? part : <Term {...part} />}
    </Fragment>
  ));
}
