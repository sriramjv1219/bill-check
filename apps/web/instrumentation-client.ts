// Next.js runs this in the browser before the page starts. The live build removes the lines below.
if (process.env.TEST_TOOLS === "on")
  // Not import(): the tools have to be there before a check goes on after a reload.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("./lib/test-tools/tools");
if (process.env.PHONE_TESTS === "on")
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("./lib/phone-tests/recorder");
