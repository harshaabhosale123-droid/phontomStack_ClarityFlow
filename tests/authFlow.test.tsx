import fs from 'node:fs';
import path from 'node:path';
import type { User } from '@supabase/supabase-js';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClarityFlowAppContent } from '../src/App';
import {
  AUTH_EMAIL_COOLDOWN_SECONDS,
  AuthContext,
  classifyAuthCallbackError,
  isSupabaseUserVerified,
  mapSupabaseAuthError,
  parseAuthCallbackParams,
  validateEmailAddress,
  validatePasswordStrength,
  type AuthContextValue,
} from '../src/context/AuthContext';
import { AuthPage } from '../src/pages/AuthPage';
import type { UserProfile } from '../src/shared/types';

function makeAuthContext(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    profile: null,
    authReady: true,
    emailVerified: false,
    pendingVerificationEmail: null,
    passwordRecoveryActive: false,
    authCallbackRouteTarget: null,
    authError: null,
    authNotice: null,
    resendCooldownSeconds: 0,
    resetCooldownSeconds: 0,
    supabaseConfigured: true,
    clearAuthError: vi.fn(),
    clearAuthNotice: vi.fn(),
    consumeAuthCallbackRouteTarget: vi.fn(() => null),
    loginWithGoogle: vi.fn(async () => {}),
    loginWithEmail: vi.fn(async () => {}),
    registerWithEmail: vi.fn(async () => {}),
    requestPasswordReset: vi.fn(async () => {}),
    updatePassword: vi.fn(async () => {}),
    cancelPasswordRecovery: vi.fn(async () => {}),
    resendVerificationEmail: vi.fn(async () => {}),
    refreshVerificationStatus: vi.fn(async () => false),
    saveProfileSettings: vi.fn(async () => {}),
    switchPortalRole: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
    ...overrides,
  };
}

function makeSupabaseUser(overrides: Partial<User> = {}): User {
  return {
    id: 'usr-auth-1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'alex@clarityflow.cv',
    email_confirmed_at: '2026-12-01T10:00:00Z',
    phone: '',
    confirmed_at: '2026-12-01T10:00:00Z',
    last_sign_in_at: '2026-12-01T10:00:00Z',
    app_metadata: { provider: 'email' },
    user_metadata: { full_name: 'Alex Rivera', portal_role: 'freelancer' },
    identities: [],
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  } as User;
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'usr-auth-1',
    fullName: 'Alex Rivera',
    email: 'alex@clarityflow.cv',
    accountType: 'freelancer',
    portalRole: 'freelancer',
    plan: 'starter',
    skills: ['React', 'TypeScript'],
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('ClarityFlow Authentication Integration (Mocked Auth State & Helpers)', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        location: {
          origin: 'https://clarityflow.cv',
          pathname: '/',
          search: '',
          hash: '',
        },
        history: {
          replaceState: vi.fn(),
        },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        matchMedia: vi.fn(() => ({
          matches: false,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
        sessionStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => {
            store.set(key, val);
          },
          removeItem: (key: string) => {
            store.delete(key);
          },
        },
      },
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window');
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });

  it('validates email and password rules strictly for signup, login, and recovery', () => {
    expect(validateEmailAddress('')).toBe('Please enter a valid email address.');
    expect(validateEmailAddress('not-an-email')).toBe('Please enter a valid email address.');
    expect(validateEmailAddress('user@clarityflow.cv')).toBeNull();

    expect(validatePasswordStrength('')).toBe('Password must be at least 6 characters long.');
    expect(validatePasswordStrength('12345')).toBe('Password must be at least 6 characters long.');
    expect(validatePasswordStrength('x'.repeat(129))).toBe(
      'Password must be 128 characters or fewer.',
    );
    expect(validatePasswordStrength('secure123')).toBeNull();
  });

  it('maps Supabase auth errors to consistent, non-leaking UX messages', () => {
    expect(mapSupabaseAuthError(new Error('User already registered'))).toContain(
      'Account already registered',
    );
    expect(mapSupabaseAuthError(new Error('Invalid login credentials'))).toContain(
      'Invalid email or password',
    );
    expect(mapSupabaseAuthError(new Error('Email not confirmed'))).toContain(
      'Please verify your email address',
    );
    expect(mapSupabaseAuthError(new Error('over_email_send_rate_limit'))).toContain(
      'Too many email or login attempts',
    );
    expect(mapSupabaseAuthError(new Error('Invalid Refresh Token: Already Used'))).toBe(
      'Session expired. Please sign in again.',
    );
    expect(mapSupabaseAuthError(new Error('New password should be different from the old password'))).toContain(
      'must be different',
    );
  });

  it('parses confirmation, PKCE, token_hash, recovery, and error callbacks from the URL', () => {
    const pkce = parseAuthCallbackParams('?code=pkce-code-123', '');
    expect(pkce.code).toBe('pkce-code-123');
    expect(pkce.hasCallbackPayload).toBe(true);

    const tokenHash = parseAuthCallbackParams('?token_hash=th-xyz&type=signup', '');
    expect(tokenHash.tokenHash).toBe('th-xyz');
    expect(tokenHash.type).toBe('signup');
    expect(tokenHash.hasCallbackPayload).toBe(true);

    const recoveryHash = parseAuthCallbackParams(
      '',
      '#access_token=at_1&refresh_token=rt_1&type=recovery',
    );
    expect(recoveryHash.accessToken).toBe('at_1');
    expect(recoveryHash.refreshToken).toBe('rt_1');
    expect(recoveryHash.type).toBe('recovery');
    expect(recoveryHash.hasCallbackPayload).toBe(true);

    const expired = parseAuthCallbackParams(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    expect(expired.errorCode).toBe('otp_expired');
    expect(classifyAuthCallbackError(expired)).toContain('Verification link expired');

    const invalid = parseAuthCallbackParams(
      '?error=server_error&error_description=Malformed+confirmation+token',
      '',
    );
    expect(classifyAuthCallbackError(invalid)).toContain('Verification failed');

    const clean = parseAuthCallbackParams('', '#workspace');
    expect(clean.hasCallbackPayload).toBe(false);
  });

  it('distinguishes verified email users and Google OAuth users from unverified signups', () => {
    expect(isSupabaseUserVerified(null)).toBe(false);
    expect(
      isSupabaseUserVerified(
        makeSupabaseUser({
          email_confirmed_at: undefined,
          confirmed_at: undefined,
          app_metadata: { provider: 'email' },
        }),
      ),
    ).toBe(false);
    expect(
      isSupabaseUserVerified(
        makeSupabaseUser({
          email_confirmed_at: '2026-12-01T10:00:00Z',
          app_metadata: { provider: 'email' },
        }),
      ),
    ).toBe(true);
    expect(
      isSupabaseUserVerified(
        makeSupabaseUser({
          email_confirmed_at: undefined,
          confirmed_at: undefined,
          app_metadata: { provider: 'google' },
        }),
      ),
    ).toBe(true);
  });

  it('renders pending email verification notice, 60s cooldown state, and blocks workspace access for unverified users', () => {
    window.location.hash = '#workspace';

    const unverifiedCtx = makeAuthContext({
      user: makeSupabaseUser({
        email_confirmed_at: undefined,
        confirmed_at: undefined,
        app_metadata: { provider: 'email' },
      }),
      emailVerified: false,
      pendingVerificationEmail: 'newuser@clarityflow.cv',
      resendCooldownSeconds: AUTH_EMAIL_COOLDOWN_SECONDS,
      authNotice: 'Check your email! We sent a verification link to newuser@clarityflow.cv.',
    });

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={unverifiedCtx}>
        <ClarityFlowAppContent />
      </AuthContext.Provider>,
    );

    expect(html).toContain('Verify your email');
    expect(html).toContain('newuser@clarityflow.cv');
    expect(html).toContain('Check your email! We sent a verification link to newuser@clarityflow.cv.');
    expect(html).toContain(`Resend Verification Email (${AUTH_EMAIL_COOLDOWN_SECONDS}s)`);
    expect(html).not.toContain('FREELANCER WORKSPACE');
    expect(html).not.toContain('CLIENT PORTAL');
  });

  it('blocks protected #workspace route when logged out and shows expired/duplicate/session-expired helper actions', () => {
    window.location.hash = '#workspace';

    const loggedOutExpiredCtx = makeAuthContext({
      user: null,
      emailVerified: false,
      authError:
        'Verification link expired. The confirmation or password reset link has expired or was already used. Request a fresh link below.',
    });

    const appHtml = renderToStaticMarkup(
      <AuthContext.Provider value={loggedOutExpiredCtx}>
        <ClarityFlowAppContent />
      </AuthContext.Provider>,
    );

    expect(appHtml).toContain('Verification link expired');
    expect(appHtml).toContain('Resend verification email');
    expect(appHtml).toContain('Reset password instead');
    expect(appHtml).toContain('Continue with Google as Freelancer');
    expect(appHtml).not.toContain('Overview');

    const duplicateCtx = makeAuthContext({
      authError:
        'Account already registered. An account with this email already exists — try signing in or resetting your password.',
    });
    const duplicateHtml = renderToStaticMarkup(
      <AuthContext.Provider value={duplicateCtx}>
        <AuthPage onBackToLanding={vi.fn()} />
      </AuthContext.Provider>,
    );
    expect(duplicateHtml).toContain('Account already registered');
    expect(duplicateHtml).toContain('Reset password instead');
  });

  it('enforces Password Recovery UI and blocks workspace access even if a recovery session exists', () => {
    window.location.hash = '#workspace';

    const recoveryCtx = makeAuthContext({
      user: makeSupabaseUser(),
      profile: makeProfile(),
      emailVerified: true,
      passwordRecoveryActive: true,
      authNotice: 'Verification successful. Enter and confirm your new password below.',
    });

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={recoveryCtx}>
        <ClarityFlowAppContent />
      </AuthContext.Provider>,
    );

    expect(html).toContain('Set a new password');
    expect(html).toContain('id="auth-new-password"');
    expect(html).toContain('id="auth-confirm-password"');
    expect(html).toContain('Update Password');
    expect(html).toContain('Verification successful. Enter and confirm your new password below.');
    expect(html).not.toContain('AI Scope Guard');
    expect(html).not.toContain('Client Portal');
  });

  it('renders verified Freelancer Workspace and Client Portal with authNotice feedback', () => {
    window.location.hash = '#workspace';

    const freelancerCtx = makeAuthContext({
      user: makeSupabaseUser(),
      profile: makeProfile({ portalRole: 'freelancer' }),
      emailVerified: true,
      authNotice: 'Verification successful! Your email is confirmed.',
    });

    const freelancerHtml = renderToStaticMarkup(
      <AuthContext.Provider value={freelancerCtx}>
        <ClarityFlowAppContent />
      </AuthContext.Provider>,
    );
    expect(freelancerHtml).toContain('Verification successful! Your email is confirmed.');
    expect(freelancerHtml).toContain('Create New Brief');

    const clientCtx = makeAuthContext({
      user: makeSupabaseUser({ email: 'client@company.com' }),
      profile: makeProfile({ portalRole: 'client', email: 'client@company.com', fullName: 'Maya Lin' }),
      emailVerified: true,
      authNotice: 'Login successful! Welcome back to ClarityFlow.',
    });

    const clientHtml = renderToStaticMarkup(
      <AuthContext.Provider value={clientCtx}>
        <ClarityFlowAppContent />
      </AuthContext.Provider>,
    );
    expect(clientHtml).toContain('CLIENT PORTAL');
    expect(clientHtml).toContain('Login successful! Welcome back to ClarityFlow.');
  });

  it('verifies auth-callback.html redirects direct email links and restricts postMessage origin', () => {
    const callbackHtml = fs.readFileSync(
      path.resolve(process.cwd(), 'public', 'auth-callback.html'),
      'utf-8',
    );
    expect(callbackHtml).toContain("if (!window.opener)");
    expect(callbackHtml).toContain("window.location.replace('/' + search + hash)");
    expect(callbackHtml).toContain('window.location.origin');
    expect(callbackHtml).not.toContain("postMessage(" + "*, '*'");
    expect(callbackHtml).not.toContain(", '*')");

    const authContextSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'context', 'AuthContext.tsx'),
      'utf-8',
    );
    expect(authContextSrc).toContain('emailRedirectTo: window.location.origin');
    expect(authContextSrc).toContain('redirectTo: window.location.origin');
    expect(authContextSrc).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(authContextSrc).not.toContain('RESEND_API_KEY');
  });
});
