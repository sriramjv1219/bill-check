import { firstProblem, type Answers } from "./answers";

// What is kept for a check, and how to recognise it when it comes back.

/** The screens a family can return to. Nothing is kept before they agree. */
export type SavedScreen = "moment";

export type Saved = { version: 1; screen: SavedScreen; answers: Answers };

const screens: SavedScreen[] = ["moment"];
const relationships = ["self", "minor", "adult", "passed"];

/** Returns the saved check, or null if it is damaged or from another version of the app. */
export function readSaved(value: unknown): Saved | null {
  const { version, screen, answers } = (value ?? {}) as Partial<Saved>;
  if (version !== 1 || !screens.includes(screen!) || !answers) return null;
  const { relationship, guardian, agreement } = answers;
  if (
    !relationships.includes(relationship!) ||
    typeof guardian !== "boolean" ||
    typeof agreement !== "boolean" ||
    firstProblem(answers)
  )
    return null;
  return {
    version,
    screen: screen!,
    answers: { relationship, guardian, agreement },
  };
}
