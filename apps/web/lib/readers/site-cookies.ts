/**
 * Our own site gets no cookies with a request. Only a private preview is different: Vercel lets nobody in there
 * without its own cookie, so the reading files and our routes would be refused.
 */
export const siteCookies: RequestCredentials =
  process.env.PRIVATE_PREVIEW === "on" ? "same-origin" : "omit";
