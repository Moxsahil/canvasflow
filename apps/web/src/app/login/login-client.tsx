'use client';

import { Suspense, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { GoogleMark, GitHubMark } from '@/components/auth/auth-shell';
import {
  SplitDivider,
  SplitPasswordInput,
  SplitShell,
  splitStyles,
} from '@/components/auth/split-shell';
import { TermsAgreement } from '@/components/legal/terms-agreement';
import { Component as PencilLoader } from '@/components/ui/loader-1';
import { safeRedirect } from '@/lib/safe-redirect';
import { cn } from '@/lib/utils';
import { oauthStartUrl, signInWithPassword } from '@/features/auth/api/signin';
import { lastSignInMethod } from '@/features/auth/last-sign-in';
import { rememberEmail, rememberedEmail, subscribeToNothing } from '@/features/auth/reset-handoff';

/**
 * What the gateway's `?error=` codes mean to a person.
 *
 * Anything unrecognised is left unshown rather than printed raw: the codes are
 * ours, and echoing an arbitrary query parameter into the page is how a
 * convincing fake message gets planted there.
 */
const OAUTH_ERRORS: Record<string, string> = {
  no_email: 'That account did not share an email address, so we could not sign you in.',
  email_unverified: 'Confirm that address with your provider first, then try again.',
  account_disabled: 'That account cannot be signed in to.',
  not_configured: 'That sign-in method is unavailable right now.',
  provider_error: 'That sign-in could not be completed. Please try again.',
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeRedirect(searchParams.get('next'), '/open');

  // Offered from the password-reset pages when the person arrives from one, so
  // the new password goes straight in. Read through an external store so the
  // server renders an empty field and the browser fills it in without a
  // hydration mismatch.
  const offered = useSyncExternalStore(subscribeToNothing, rememberedEmail, () => '');
  const lastUsed = useSyncExternalStore(subscribeToNothing, lastSignInMethod, () => null);
  const [typed, setTyped] = useState<string | null>(null);
  const email = typed ?? offered;
  const justReset = searchParams.get('reset') === '1';
  const [password, setPassword] = useState('');
  // The OAuth callback cannot render a message, so it says what happened in
  // the URL and this is where it gets read.
  const [error, setError] = useState<string | null>(
    () => OAUTH_ERRORS[searchParams.get('error') ?? ''] ?? null,
  );
  const [loading, setLoading] = useState(false);

  async function handleCredentialsSignIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const result = await signInWithPassword({ email, password });

    setLoading(false);

    if (!result.ok) {
      setError(result.error ?? 'Invalid email or password');
      return;
    }

    // `refresh` as well as `push`, because the session arrived as a cookie
    // rather than as anything React knows about. Without it the destination
    // renders from a cache built while nobody was signed in.
    router.push(next);
    router.refresh();
  }

  return (
    <SplitShell
      heading="Welcome back"
      sub="Sign in to pick up the board you left open"
      footer={
        <>
          Don&apos;t have an account?{' '}
          {/* Carries `next`, so somebody sent here from an invitation who
              turns out to need an account still ends up back at it. */}
          <Link href={withNext('/signup', next)} className={splitStyles.link}>
            Sign up
          </Link>
        </>
      }
    >
      <div className="space-y-5 short:space-y-3">
        <div className="space-y-3 short:space-y-2">
          <LastUsed show={lastUsed === 'google'}>
            <button
              type="button"
              aria-describedby={lastUsed === 'google' ? LAST_USED_ID : undefined}
              className={splitStyles.provider}
              onClick={() => {
                window.location.href = oauthStartUrl('google', next);
              }}
            >
              <GoogleMark />
              Continue with Google
            </button>
          </LastUsed>
          <LastUsed show={lastUsed === 'github'}>
            <button
              type="button"
              aria-describedby={lastUsed === 'github' ? LAST_USED_ID : undefined}
              className={splitStyles.provider}
              onClick={() => {
                window.location.href = oauthStartUrl('github', next);
              }}
            >
              <GitHubMark />
              Continue with GitHub
            </button>
          </LastUsed>
        </div>

        <SplitDivider />

        <form onSubmit={handleCredentialsSignIn} className="space-y-4 short:space-y-3">
          <div className="space-y-2.5 short:space-y-1.5">
            <label htmlFor="login-email" className={splitStyles.label}>
              Email
            </label>
            <input
              id="login-email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="username"
              required
              className={splitStyles.field}
            />
          </div>
          <div className="space-y-2.5 short:space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className={splitStyles.label}>
                Password
              </label>
              <Link
                href="/forgot-password"
                // Carried to the next page so it does not have to be typed twice.
                onClick={() => rememberEmail(email)}
                className={cn('text-xs', splitStyles.quietLink)}
              >
                Forgot password?
              </Link>
            </div>
            <SplitPasswordInput
              id="login-password"
              placeholder="Enter your password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          ) : (
            justReset && (
              <p role="status" className="text-sm text-emerald-400">
                Password updated. Sign in with your new password.
              </p>
            )
          )}

          <LastUsed show={lastUsed === 'password'}>
            <button
              type="submit"
              disabled={loading}
              aria-describedby={lastUsed === 'password' ? LAST_USED_ID : undefined}
              className={splitStyles.submit}
            >
              {loading ? (
                <>
                  <PencilLoader className="h-7 w-7" />
                  <span className="sr-only">Signing in</span>
                </>
              ) : (
                'Sign in'
              )}
            </button>
          </LastUsed>
        </form>
      </div>

      {/* Here as well as on signup: the provider buttons above create an account
          for anybody who does not have one yet. */}
      <TermsAgreement className={splitStyles.agreement} linkClassName={splitStyles.agreementLink} />
    </SplitShell>
  );
}

const LAST_USED_ID = 'login-last-used';

/**
 * Tags the way in this browser used last time.
 *
 * The tag sits on the button's corner, out of the flow, so it moves nothing
 * and cannot run into the label on a narrow phone. It is beside the button
 * rather than inside it, so the button keeps its name and the tag is read out
 * as its description.
 */
function LastUsed({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      {show && (
        <span
          id={LAST_USED_ID}
          className="pointer-events-none absolute -top-2.5 -right-2 rounded-full bg-[#27272a] px-2 py-0.5 text-[11px] leading-3.5 font-medium text-[#fafafa] ring-1 ring-white/15"
        >
          Last used
        </span>
      )}
    </div>
  );
}

/** A page between the sign-in and sign-up forms, keeping where to go afterwards. */
function withNext(path: string, next: string): string {
  return next === '/open' ? path : `${path}?${new URLSearchParams({ next }).toString()}`;
}

export function LoginClient() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
