/** A part of the app is not on our site any more, because a newer version was published since this page opened. */
export class Updated extends Error {}

/** Whether our site can be reached. If it can, a file that does not load is gone. */
export const siteAnswers = () =>
  fetch("/icon.svg", { cache: "no-store" }).then(
    ({ ok }) => ok,
    () => false,
  );
