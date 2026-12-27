import {
  change,
  firstProblem,
  noAnswers,
  type Answers,
  type Problem,
} from "./answers";

// One check, from the notice to the end. It is kept outside React, so drawing a screen twice changes nothing.

export type State = {
  /** "opening" shows only the app's name, until the right screen is known. */
  screen: "opening" | "consent" | "declined" | "moment";
  answers: Answers;
  /** What stopped "Agree and continue". A new object each time, so each press moves to the field again. */
  problem: { field: Problem } | null;
};

export const opening: State = {
  screen: "opening",
  answers: noAnswers,
  problem: null,
};

const fresh: State = { ...opening, screen: "consent" };

export function createCheck() {
  let state = fresh;
  const listeners = new Set<() => void>();

  const set = (changes: Partial<State>) => {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  };

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** "Check a bill", or "Read the notice again". An unfinished check stays as it is. */
    begin() {
      if (state.screen === "declined") set(fresh);
    },

    answer(changes: Partial<Answers>) {
      const answers = change(state.answers, changes);
      const solved = firstProblem(answers) !== state.problem?.field;
      set({ answers, problem: solved ? null : state.problem });
    },

    agree() {
      const field = firstProblem(state.answers);
      set(field ? { problem: { field } } : { problem: null, screen: "moment" });
    },

    /** "I do not agree". Every answer is forgotten. */
    decline() {
      set({ ...fresh, screen: "declined" });
    },
  };
}

export type Check = ReturnType<typeof createCheck>;
