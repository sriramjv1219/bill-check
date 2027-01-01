import data from "../data/counts.json" with { type: "json" };

/** Off until the legal check. While it is off, the phone sends nothing and the server counts nothing. */
export const countsAreOn: boolean = data.on;

// F7 Q11: assumed.
export const countStages = ["read", "looked_again", "report"] as const;
export type CountStage = (typeof countStages)[number];
