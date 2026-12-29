type Env = Record<string, string | undefined>;

/** Whether this is a private preview on Vercel, which opens only with a sign-in or a share link. */
export const isPreview = (env: Env) => env.VERCEL_ENV === "preview";

/**
 * Whether this build has the page with the phone tests (S35). Only a private preview and the test build have it. The
 * live site never does, whatever else is set.
 */
export const hasPhoneTests = (env: Env) =>
  env.VERCEL_ENV !== "production" &&
  (isPreview(env) || env.BILL_CHECK_TEST_BUILD === "1");

const isolated = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];
/** Set by the page with the phone tests, while a test runs. */
export const cookie = "phone-test";

/**
 * With these, the browser allows several threads and tells how much memory the page uses. The app itself has them only
 * while a phone test runs, so the other browser tests see it as families do.
 */
export const phoneTestHeaders = [
  { source: "/phone-test", headers: isolated },
  ...["/", "/check"].map((source) => ({
    source,
    has: [{ type: "cookie" as const, key: cookie }],
    headers: isolated,
  })),
  ...["/_next/static/:path*", "/readers/:path*"].map((source) => ({
    source,
    headers: isolated.slice(1),
  })),
];
