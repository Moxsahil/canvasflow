import { LAST_SIGN_IN_COOKIE, SIGN_IN_METHODS, type SignInMethod } from '@canvasflow/types';

/**
 * How this browser last signed in, or null if it never has. Anything but a
 * method the page offers counts as never.
 */
export function lastSignInMethod(): SignInMethod | null {
  const prefix = `${LAST_SIGN_IN_COOKIE}=`;
  const value = document.cookie
    .split('; ')
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
  return SIGN_IN_METHODS.find((method) => method === value) ?? null;
}
