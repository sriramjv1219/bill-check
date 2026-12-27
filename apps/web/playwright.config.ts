import { defineConfig, devices } from "@playwright/test";

const live = "http://localhost:4310";
const withTools = "http://localhost:4311";

// On a Mac, Chrome starts from a temporary copy of itself, and several starting together can delete each
// other's copy. The first name turns that off. A second list replaces Playwright's own, so the rest
// repeats the parts of it that matter here: no forced HTTPS, and no requests of Chrome's own.
const chromeFeaturesOff = [
  "MacAppCodeSignClone",
  "HttpsUpgrades",
  "HttpsFirstBalancedModeAutoEnable",
  "DestroyProfileOnBrowserClose",
  "PaintHolding",
  "ThirdPartyStoragePartitioning",
  "OptimizationHints",
  "NetworkTimeServiceQuerying",
  "AimEnabled",
  "PreconnectToSearch",
];

const phone = { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } };
const desktop = devices["Desktop Chrome"];

// Tests that need the dummy worker or a made-up page. S11 runs on both builds.
const toolTests = [/s11-/, /\.tools\.spec\.ts$/];

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  fullyParallel: true,
  timeout: 15_000,
  reporter: "list",
  use: {
    channel: "chrome",
    launchOptions: {
      args: [`--disable-features=${chromeFeaturesOff.join(",")}`],
    },
  },
  webServer: [
    { command: "npm run start -- -p 4310", url: live },
    {
      command: "npm run start -- -p 4311",
      url: withTools,
      env: { BILL_CHECK_TEST_BUILD: "1" },
    },
  ],
  projects: [
    {
      name: "phone",
      testIgnore: /\.tools\.spec\.ts$/,
      use: { ...phone, baseURL: live },
    },
    {
      name: "desktop",
      testIgnore: /\.tools\.spec\.ts$/,
      use: { ...desktop, baseURL: live },
    },
    {
      name: "phone, test build",
      testMatch: toolTests,
      use: { ...phone, baseURL: withTools },
    },
    {
      name: "desktop, test build",
      testMatch: toolTests,
      use: { ...desktop, baseURL: withTools },
    },
  ],
});
