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
