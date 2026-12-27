// Every sentence a family can read. Approved wording only: ask before adding or changing one.
export const wording = {
  appName: "Bill Check",
  appDescription: "Check a hospital bill, line by line",
  start: {
    heading: "Understand a hospital bill, one line at a time",
    intro:
      "Add photos or a PDF of the bill. We read the lines, show where the money went, and suggest polite questions for the hospital.",
    points: [
      "Free, with no sign-up",
      "No name or phone number asked",
      "Your phone reads the bill first. An AI service helps only with pages or rows your phone cannot read clearly",
      "We never keep the pages on a server",
      "Your phone's copy is erased when you finish",
    ],
    limitsHeading: "What this does not do",
    limits:
      "It does not give medical or legal advice, and it cannot prove that a bill is right or wrong. It does not contact the hospital.",
    begin: "Check a bill",
  },
  consent: {
    heading: "Before you add the bill",
  },
  notFound: {
    heading: "We could not find this page.",
    back: "Back to start",
  },
  failed: {
    heading: "Something went wrong. Please try again.",
    again: "Start again",
  },
} as const;
