import type { Block, Paper } from "@bill-check/core";
import { Row } from "./overview";

const plain = "wrap-anywhere whitespace-pre-line";

function Part({ block }: { block: Block }) {
  switch (block.is) {
    case "title":
      return null; // The heading of the screen says it.
    case "heading":
      return <h2 className={`text-lg font-bold ${plain}`}>{block.text}</h2>;
    case "text":
      return (
        <p
          className={`${plain} ${block.strong ? "font-semibold" : ""} ${block.soft ? "text-muted-foreground" : ""}`}
        >
          {block.text}
        </p>
      );
    case "row":
      return (
        <div>
          <Row label={block.label} strong={block.strong}>
            {block.value}
          </Row>
          {block.note && <p className="text-muted-foreground">{block.note}</p>}
        </div>
      );
    case "blank":
      return (
        <p className="flex items-end gap-2">
          <span>{block.label}:</span>
          {/* Written by hand on the paper. Never asked for here. */}
          <span aria-hidden className="h-5 flex-1 border-b border-foreground" />
        </p>
      );
    case "numbered":
      return (
        <ol className="grid list-decimal gap-3 pl-6">
          {block.items.map(({ text, after }, i) => (
            <li key={i}>
              <p className={plain}>{text}</p>
              {after && <p className="font-semibold wrap-anywhere">{after}</p>}
            </li>
          ))}
        </ol>
      );
    case "list":
      return (
        <ul className="grid list-disc gap-2 pl-6">
          {block.items.map((item, i) => (
            <li key={i} className={plain}>
              {item}
            </li>
          ))}
        </ul>
      );
    case "rule":
      return <hr />;
  }
}

/** A paper on the screen, from the same parts as its PDF. */
export function PaperBody({ paper }: { paper: Paper }) {
  return (
    <div className="grid gap-3 rounded-lg border p-4">
      {paper.blocks.map((block, i) => (
        <Part key={i} block={block} />
      ))}
    </div>
  );
}
