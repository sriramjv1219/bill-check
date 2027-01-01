// The words of "Before you go", of saving a copy and of deleting it. Those of the approved mockup and design are used
// as they are. The rest are drafts: see Q15 in docs/features/F7-open-questions.md.

export const savingWords = {
  leaving: {
    optional:
      "These questions are optional. We keep your answers only if you choose to save on the next screen.",
    rate: "Rate each point",
    ratings: {
      helpful: "Helpful",
      not_helpful: "Not helpful",
      wrong: "Wrong",
    },
    usefulness: "How useful was this? 1 is not useful, 5 is very useful",
    recommend:
      "How likely are you to recommend this? 0 is not likely, 10 is very likely",
    plan: "What will you do next?",
    choose: "Choose one",
    plans: {
      desk: "Ask at the billing desk",
      letter: "Send a letter",
      itemised: "Ask for an itemised bill",
      nothing: "Nothing for now",
      unsure: "Not sure",
    },
    next: "Continue",
  },
  save: {
    heading: "May we keep a copy without names?",
    why: "It helps us improve the checks. Your report is the same either way.",
    keptHeading: "What we would keep",
    kept: "Items, amounts, what we found, your answers, the month of the bill, the number of nights, and the hospital name and city read from the bill.",
    neverHeading: "What we never keep",
    never:
      "Bill pages, patient name, hospital number, phone, address, exact dates or the reason for admission.",
    until: "It is deleted within 3 months. You get a code to delete it sooner.",
    agree: "I agree to keep a copy without names, as described above.",
    save: "Save a copy",
    skip: "Do not save, finish",
    tick: 'Please tick the box to agree, or choose "Do not save".',
    saving: "Saving your copy",
  },
  failed: {
    heading: "We could not save a copy",
    text: "Your report is safe, and nothing is lost. Trying again will not create two copies.",
    again: "Try again",
    finish: "Finish without saving",
    unsure:
      "We could not tell whether a copy reached us. If it did, this code deletes it.",
  },
  code: {
    heading: "Keep this deletion code",
    only: "This is the only way to delete the saved copy early. We cannot find it for you later.",
    name: "Your deletion code",
    copy: "Copy the code",
    copied: "Code copied.",
    notCopied: "Please write the code down.",
    how: 'To use it, open Bill Check and choose "Delete my saved data".',
    finish: "I have kept the code, finish",
  },
  finished: {
    saved:
      "The copy without names is deleted within 3 months, or sooner with your code.",
    unsure:
      "We could not tell whether a copy was saved. If it was, it is deleted within 3 months.",
  },
  discard: {
    saved:
      "The copy you saved stays with us until you delete it with your code.",
    unsure:
      "We could not tell whether a copy reached us. Only this code can delete it:",
  },
  delete: {
    open: "Delete my saved data",
    text: "Enter the code we gave you when you saved.",
    label: "Deletion code",
    hint: "26 letters and numbers",
    action: "Delete",
    deleting: "Deleting your copy",
    wrong:
      "That code did not match, so nothing was deleted. Please check it and try again.",
    unreachable:
      "We could not reach our server, so nothing was deleted. Please try again.",
    done: "Your saved copy is deleted",
    nothing: "Nothing from that bill remains with us.",
    backToCheck: "Back to my check",
    backToStart: "Back to start",
  },
};
