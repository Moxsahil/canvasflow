/** The ways into an account that the sign-in page offers. */
export const SIGN_IN_METHODS = ['google', 'github', 'password'] as const;
export type SignInMethod = (typeof SIGN_IN_METHODS)[number];

/**
 * The cookie naming how this browser last signed in, so the sign-in page can
 * mark that option. The gateway sets it; the web app reads it.
 */
export const LAST_SIGN_IN_COOKIE = 'cf.last-sign-in';
