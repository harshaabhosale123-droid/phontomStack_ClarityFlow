import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, requireSupabaseClient, supabase } from '../lib/supabase';
import { formatFriendlySupabaseError } from '../lib/supabaseError';
import {
  getOrCreateUserProfile,
  updateUserProfile,
  type UserProfileUpdateInput,
} from '../lib/supabaseService';
import type { PortalRole, UserProfile } from '../shared/types';

const PREFERRED_ROLE_KEY = 'cf_preferred_portal_role';
const OAUTH_PENDING_KEY = 'cf_oauth_pending';
const RESEND_COOLDOWN_KEY = 'cf_resend_verification_until';
const RESET_COOLDOWN_KEY = 'cf_reset_password_until';
export const AUTH_EMAIL_COOLDOWN_SECONDS = 60;

export type AuthCallbackRouteTarget = 'auth' | 'workspace' | null;

export interface ParsedAuthCallbackParams {
  code: string | null;
  tokenHash: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  hasCallbackPayload: boolean;
}

export function parseAuthCallbackParams(search: string, hash: string): ParsedAuthCallbackParams {
  const searchParams = new URLSearchParams(search || '');
  const hashClean = (hash || '').replace(/^#/, '');
  const hashParams = new URLSearchParams(hashClean);

  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');
  const type = hashParams.get('type') || searchParams.get('type');
  const error = searchParams.get('error') || hashParams.get('error');
  const errorCode = searchParams.get('error_code') || hashParams.get('error_code');
  const errorDescription =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('message') ||
    hashParams.get('message');

  const hasCallbackPayload = Boolean(
    code || tokenHash || accessToken || error || errorCode || errorDescription || type,
  );

  return {
    code,
    tokenHash,
    accessToken,
    refreshToken,
    type,
    error,
    errorCode,
    errorDescription,
    hasCallbackPayload,
  };
}

export function classifyAuthCallbackError(params: {
  error?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
}): string {
  const code = (params.errorCode || '').toLowerCase();
  const desc = (params.errorDescription || '').replace(/\+/g, ' ').trim();
  const raw = `${code} ${params.error || ''} ${desc}`.toLowerCase();

  if (
    code === 'otp_expired' ||
    raw.includes('expired') ||
    raw.includes('otp_expired') ||
    raw.includes('token has expired')
  ) {
    return 'Verification link expired. The confirmation or password reset link has expired or was already used. Request a fresh link below.';
  }

  return `Verification failed. ${desc || 'The authentication link is invalid or could not be verified.'}`;
}

export function validateEmailAddress(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePasswordStrength(password: string): string | null {
  if (!password || password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

function readCooldownRemaining(storageKey: string): number {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until)) return 0;
    const remaining = Math.ceil((until - Date.now()) / 1000);
    if (remaining <= 0) {
      sessionStorage.removeItem(storageKey);
      return 0;
    }
    return remaining;
  } catch {
    return 0;
  }
}

function startCooldownStorage(storageKey: string, seconds = AUTH_EMAIL_COOLDOWN_SECONDS): number {
  try {
    sessionStorage.setItem(storageKey, String(Date.now() + seconds * 1000));
  } catch {
    // Ignore storage access errors
  }
  return seconds;
}

function readStoredPreferredRole(): PortalRole | undefined {
  try {
    const val = sessionStorage.getItem(PREFERRED_ROLE_KEY);
    if (val === 'freelancer' || val === 'client') return val;
  } catch {
    // Ignore storage access errors
  }
  return undefined;
}

function writeStoredPreferredRole(role?: PortalRole) {
  try {
    if (role) {
      sessionStorage.setItem(PREFERRED_ROLE_KEY, role);
    } else {
      sessionStorage.removeItem(PREFERRED_ROLE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function consumeOAuthPendingFlag(): boolean {
  try {
    const pending = sessionStorage.getItem(OAUTH_PENDING_KEY) === '1';
    if (pending) {
      sessionStorage.removeItem(OAUTH_PENDING_KEY);
    }
    return pending;
  } catch {
    return false;
  }
}

function setOAuthPendingFlag(active: boolean) {
  try {
    if (active) {
      sessionStorage.setItem(OAUTH_PENDING_KEY, '1');
    } else {
      sessionStorage.removeItem(OAUTH_PENDING_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function isSupabaseUserVerified(user: User | null): boolean {
  if (!user) return false;
  const isGoogle = user.app_metadata?.provider === 'google';
  return Boolean(user.email_confirmed_at || user.confirmed_at || isGoogle);
}

export function getSupabaseUserDisplayName(user: User | null): string {
  if (!user) return '';
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const candidate = meta?.full_name ?? meta?.name;
  return typeof candidate === 'string' ? candidate : '';
}

export function getSupabaseUserAvatar(user: User | null): string {
  if (!user) return '';
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const candidate = meta?.avatar_url ?? meta?.picture;
  return typeof candidate === 'string' ? candidate : '';
}

export interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  emailVerified: boolean;
  pendingVerificationEmail: string | null;
  passwordRecoveryActive: boolean;
  authCallbackRouteTarget: AuthCallbackRouteTarget;
  authError: string | null;
  authNotice: string | null;
  resendCooldownSeconds: number;
  resetCooldownSeconds: number;
  supabaseConfigured: boolean;
  clearAuthError: () => void;
  clearAuthNotice: () => void;
  consumeAuthCallbackRouteTarget: () => AuthCallbackRouteTarget;
  loginWithGoogle: (preferredRole?: PortalRole) => Promise<void>;
  loginWithEmail: (email: string, password: string, preferredRole?: PortalRole) => Promise<void>;
  registerWithEmail: (
    fullName: string,
    email: string,
    password: string,
    preferredRole?: PortalRole,
  ) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  cancelPasswordRecovery: () => Promise<void>;
  resendVerificationEmail: (emailOverride?: string) => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  saveProfileSettings: (updates: UserProfileUpdateInput) => Promise<void>;
  switchPortalRole: (nextRole: PortalRole) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function mapSupabaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || 'Authentication failed.');
  const lower = msg.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address from the confirmation link in your inbox before signing in.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already been registered') ||
    lower.includes('account already registered')
  ) {
    return 'Account already registered. An account with this email already exists — try signing in or resetting your password.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('new password should be different') || lower.includes('same_password')) {
    return 'Your new password must be different from your current password.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('otp_expired') || lower.includes('token has expired')) {
    return 'Verification link expired. Please request a new email link.';
  }
  if (
    lower.includes('jwt expired') ||
    lower.includes('session_not_found') ||
    lower.includes('invalid refresh token') ||
    lower.includes('refresh_token_not_found')
  ) {
    return 'Session expired. Please sign in again.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('over_email_send_rate_limit')) {
    return 'Too many email or login attempts. Please wait a minute before trying again.';
  }
  if (lower.includes('provider is not enabled') || lower.includes('provider not enabled')) {
    return 'Google provider is not enabled in your Supabase Auth settings yet. Please enable Google in Supabase Dashboard -> Authentication -> Providers.';
  }
  if (lower.includes('popup') && lower.includes('block')) {
    return 'Popup window was blocked by your browser. Please allow popups for this site to sign in with Google.';
  }
  if (lower.includes('access_denied') || lower.includes('cancelled')) {
    return 'Google sign-in was cancelled or access was denied.';
  }
  if (lower.includes('redirect_uri_mismatch') || lower.includes('redirect url')) {
    return 'OAuth redirect URI mismatch. Please verify that the callback URL is added in Supabase URL Configuration and Google Cloud Console.';
  }
  if (lower.includes('unauthorized_client')) {
    return 'Google OAuth Client ID is invalid or not yet configured in Supabase.';
  }
  return msg;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [passwordRecoveryActive, setPasswordRecoveryActive] = useState(false);
  const [authCallbackRouteTarget, setAuthCallbackRouteTarget] =
    useState<AuthCallbackRouteTarget>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState<number>(() =>
    readCooldownRemaining(RESEND_COOLDOWN_KEY),
  );
  const [resetCooldownSeconds, setResetCooldownSeconds] = useState<number>(() =>
    readCooldownRemaining(RESET_COOLDOWN_KEY),
  );

  const inFlightSyncRef = useRef<Map<string, Promise<void>>>(new Map());
  const intentionalLogoutRef = useRef(false);
  const hadActiveSessionRef = useRef(false);

  useEffect(() => {
    if (resendCooldownSeconds <= 0 && resetCooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSeconds(readCooldownRemaining(RESEND_COOLDOWN_KEY));
      setResetCooldownSeconds(readCooldownRemaining(RESET_COOLDOWN_KEY));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSeconds, resetCooldownSeconds]);

  const syncUserProfile = useCallback(async (nextUser: User | null, preferredRole?: PortalRole) => {
    if (!nextUser) {
      setProfile(null);
      return;
    }
    if (!isSupabaseUserVerified(nextUser)) {
      setProfile(null);
      setPendingVerificationEmail(nextUser.email || null);
      return;
    }

    setPendingVerificationEmail(null);
    hadActiveSessionRef.current = true;
    const metaRole = (nextUser.user_metadata as Record<string, unknown> | undefined)?.portal_role;
    const effectivePreferredRole =
      preferredRole ??
      readStoredPreferredRole() ??
      (metaRole === 'freelancer' || metaRole === 'client' ? metaRole : undefined);
    const syncKey = `${nextUser.id}:${effectivePreferredRole || 'default'}`;

    const existingPromise = inFlightSyncRef.current.get(syncKey);
    if (existingPromise) {
      await existingPromise;
      return;
    }

    const syncTask = (async () => {
      try {
        const fallbackName =
          getSupabaseUserDisplayName(nextUser) ||
          nextUser.email?.split('@')[0] ||
          (effectivePreferredRole === 'client' ? 'Client' : 'Freelancer');
        const p = await getOrCreateUserProfile({
          uid: nextUser.id,
          fullName: fallbackName,
          email: nextUser.email || '',
          profileImage: getSupabaseUserAvatar(nextUser),
          preferredRole: effectivePreferredRole,
        });
        writeStoredPreferredRole(undefined);
        setProfile(p);
      } catch (err) {
        setAuthError(formatFriendlySupabaseError(err));
      } finally {
        inFlightSyncRef.current.delete(syncKey);
      }
    })();

    inFlightSyncRef.current.set(syncKey, syncTask);
    await syncTask;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let mounted = true;
    const client = supabase;

    const callbackParams =
      typeof window !== 'undefined'
        ? parseAuthCallbackParams(window.location.search, window.location.hash)
        : parseAuthCallbackParams('', '');

    const initAuth = async () => {
      if (callbackParams.error || callbackParams.errorCode || callbackParams.errorDescription) {
        const errMsg = classifyAuthCallbackError(callbackParams);
        if (mounted) {
          setAuthError(errMsg);
          setAuthCallbackRouteTarget('auth');
        }
      }

      if (callbackParams.type === 'recovery' && !callbackParams.error) {
        if (mounted) {
          setPasswordRecoveryActive(true);
          setAuthCallbackRouteTarget('auth');
          setAuthNotice('Verification successful. Choose a new password for your account below.');
        }
      }

      // Handle explicit token_hash links (if email template or link forwards token_hash & type)
      if (callbackParams.tokenHash && callbackParams.type && !callbackParams.error) {
        const otpType =
          callbackParams.type === 'recovery' ||
          callbackParams.type === 'signup' ||
          callbackParams.type === 'email_change' ||
          callbackParams.type === 'email'
            ? callbackParams.type
            : 'email';
        const { error: otpError } = await client.auth.verifyOtp({
          token_hash: callbackParams.tokenHash,
          type: otpType,
        });
        if (otpError && mounted) {
          setAuthError(
            classifyAuthCallbackError({
              error: otpError.message,
              errorCode: (otpError as { code?: string }).code,
              errorDescription: otpError.message,
            }),
          );
          setAuthCallbackRouteTarget('auth');
        }
      }

      const { data, error } = await client.auth.getSession();
      if (!mounted) return;

      if (error) {
        if (callbackParams.hasCallbackPayload) {
          setAuthError(
            classifyAuthCallbackError({
              error: error.message,
              errorCode: (error as { code?: string }).code,
              errorDescription: error.message,
            }),
          );
          setAuthCallbackRouteTarget('auth');
        } else {
          setAuthError(mapSupabaseAuthError(error));
        }
      }

      const nextUser = data.session?.user ?? null;
      setUser(nextUser);
      await syncUserProfile(nextUser);

      if (mounted && nextUser && isSupabaseUserVerified(nextUser)) {
        if (callbackParams.type === 'recovery') {
          setPasswordRecoveryActive(true);
          setAuthCallbackRouteTarget('auth');
        } else if (
          callbackParams.hasCallbackPayload &&
          !callbackParams.error &&
          !callbackParams.errorCode
        ) {
          setAuthNotice('Verification successful! Your email is confirmed.');
          setAuthCallbackRouteTarget('workspace');
        }
      } else if (
        mounted &&
        callbackParams.hasCallbackPayload &&
        !callbackParams.error &&
        !nextUser
      ) {
        // E.g. link already consumed or missing session
        setAuthError(
          'Verification failed. The link may have expired or already been used — sign in or request a new link below.',
        );
        setAuthCallbackRouteTarget('auth');
      }

      if (typeof window !== 'undefined' && callbackParams.hasCallbackPayload) {
        const keepWorkspaceHash =
          !callbackParams.error && window.location.hash === '#workspace' ? '#workspace' : '';
        const cleanPath =
          window.location.pathname === '/auth/callback' ||
          window.location.pathname === '/auth/callback/' ||
          window.location.pathname === '/auth-callback.html'
            ? '/'
            : window.location.pathname;
        window.history.replaceState(null, '', cleanPath + keepWorkspaceHash);
      }

      if (mounted) setAuthReady(true);
    };

    void initAuth();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;

      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryActive(true);
        setAuthCallbackRouteTarget('auth');
        setAuthNotice('Verification successful. Enter and confirm your new password below.');
      } else if (event === 'SIGNED_OUT') {
        if (hadActiveSessionRef.current && !intentionalLogoutRef.current) {
          setAuthError('Session expired. Please sign in again.');
          setAuthCallbackRouteTarget('auth');
        }
        hadActiveSessionRef.current = false;
        intentionalLogoutRef.current = false;
        setPasswordRecoveryActive(false);
      }

      setUser(nextUser);
      await syncUserProfile(nextUser);
      if (mounted) setAuthReady(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [syncUserProfile]);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);
  const consumeAuthCallbackRouteTarget = useCallback((): AuthCallbackRouteTarget => {
    const current = authCallbackRouteTarget;
    if (current !== null) {
      setAuthCallbackRouteTarget(null);
    }
    return current;
  }, [authCallbackRouteTarget]);

  const loginWithGoogle = useCallback(
    async (preferredRole?: PortalRole) => {
      setAuthError(null);
      setAuthNotice(null);
      if (preferredRole) writeStoredPreferredRole(preferredRole);
      setOAuthPendingFlag(true);

      try {
        const client = requireSupabaseClient();
        const callbackUrl = `${window.location.origin}/auth-callback.html`;

        const { data, error } = await client.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: callbackUrl,
            skipBrowserRedirect: true,
            queryParams: {
              prompt: 'select_account',
              access_type: 'offline',
            },
          },
        });

        if (error) throw error;
        if (!data?.url) {
          throw new Error('Supabase did not return an OAuth authorization URL.');
        }

        const width = 560;
        const height = 680;
        const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
        const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
        const popup = window.open(
          data.url,
          'clarityflow_google_oauth',
          `width=${width},height=${height},left=${left},top=${top},status=no,toolbar=no,menubar=no,resizable=yes,scrollbars=yes`,
        );

        if (!popup) {
          throw new Error(
            'Popup window was blocked by your browser. Please allow popups for this site to sign in with Google.',
          );
        }

        await new Promise<void>((resolve, reject) => {
          let finished = false;
          let pollTimer: number | null = null;

          const cleanup = () => {
            finished = true;
            if (pollTimer !== null) {
              window.clearInterval(pollTimer);
              pollTimer = null;
            }
            window.removeEventListener('message', handleMessage);
            window.removeEventListener('storage', handleStorage);
            try {
              localStorage.removeItem('clarityflow_oauth_result');
            } catch {
              // Ignore storage removal errors
            }
            setOAuthPendingFlag(false);
          };

          const handleSuccessData = async (payload: { hash?: string; search?: string }) => {
            if (finished) return;
            cleanup();

            try {
              if (payload.search) {
                const searchParams = new URLSearchParams(payload.search);
                const code = searchParams.get('code');
                if (code) {
                  await client.auth.exchangeCodeForSession(code);
                }
              }

              if (payload.hash) {
                const hashParams = new URLSearchParams(payload.hash.replace(/^#/, ''));
                const access_token = hashParams.get('access_token');
                const refresh_token = hashParams.get('refresh_token');
                if (access_token && refresh_token) {
                  await client.auth.setSession({ access_token, refresh_token });
                }
              }

              const { data: sessionData, error: sessionErr } = await client.auth.getSession();
              if (sessionErr) throw sessionErr;

              const currentUser = sessionData?.session?.user ?? null;
              if (currentUser) {
                setUser(currentUser);
                await syncUserProfile(currentUser);
                setAuthNotice('Login successful! Signed in with Google.');
              }
              resolve();
            } catch (err) {
              const msg = mapSupabaseAuthError(err);
              setAuthError(msg);
              reject(new Error(msg));
            }
          };

          const handleError = (errMsg: string) => {
            if (finished) return;
            cleanup();
            writeStoredPreferredRole(undefined);
            const mapped = mapSupabaseAuthError(errMsg);
            setAuthError(mapped);
            reject(new Error(mapped));
          };

          const handleMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type === 'CLARITYFLOW_AUTH_SUCCESS') {
              void handleSuccessData({ hash: event.data.hash, search: event.data.search });
            } else if (event.data?.type === 'CLARITYFLOW_AUTH_ERROR') {
              handleError(event.data.error || 'Google authentication failed');
            }
          };

          const handleStorage = (event: StorageEvent) => {
            if (event.key === 'clarityflow_oauth_result' && event.newValue) {
              try {
                const parsed = JSON.parse(event.newValue) as {
                  type?: string;
                  hash?: string;
                  search?: string;
                  error?: string;
                };
                if (parsed?.type === 'CLARITYFLOW_AUTH_SUCCESS') {
                  void handleSuccessData({ hash: parsed.hash, search: parsed.search });
                } else if (parsed?.type === 'CLARITYFLOW_AUTH_ERROR') {
                  handleError(parsed.error || 'Google authentication failed');
                }
              } catch {
                // Ignore JSON parse errors
              }
            }
          };

          window.addEventListener('message', handleMessage);
          window.addEventListener('storage', handleStorage);

          pollTimer = window.setInterval(async () => {
            try {
              const stored = localStorage.getItem('clarityflow_oauth_result');
              if (stored) {
                const parsed = JSON.parse(stored) as {
                  type?: string;
                  hash?: string;
                  search?: string;
                  error?: string;
                };
                if (parsed?.type === 'CLARITYFLOW_AUTH_SUCCESS') {
                  void handleSuccessData({ hash: parsed.hash, search: parsed.search });
                  return;
                } else if (parsed?.type === 'CLARITYFLOW_AUTH_ERROR') {
                  handleError(parsed.error || 'Google authentication failed');
                  return;
                }
              }
            } catch {
              // Ignore localStorage polling errors
            }

            if (popup.closed) {
              try {
                const { data: sessionData } = await client.auth.getSession();
                if (sessionData?.session?.user) {
                  void handleSuccessData({});
                  return;
                }
              } catch {
                // Ignore session check errors on close
              }

              cleanup();
              writeStoredPreferredRole(undefined);
              resolve();
            }
          }, 500);

          setTimeout(() => {
            if (!finished) {
              cleanup();
              writeStoredPreferredRole(undefined);
              reject(new Error('Google sign-in took too long. Please try again.'));
            }
          }, 5 * 60 * 1000);
        });
      } catch (err) {
        writeStoredPreferredRole(undefined);
        setOAuthPendingFlag(false);
        const msg = mapSupabaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [syncUserProfile],
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string, preferredRole?: PortalRole) => {
      setAuthError(null);
      setAuthNotice(null);

      const emailErr = validateEmailAddress(email);
      if (emailErr) {
        setAuthError(emailErr);
        throw new Error(emailErr);
      }
      if (!password) {
        const pwErr = 'Please enter your password.';
        setAuthError(pwErr);
        throw new Error(pwErr);
      }

      if (preferredRole) writeStoredPreferredRole(preferredRole);
      try {
        const client = requireSupabaseClient();
        const { data, error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setPendingVerificationEmail(email.trim().toLowerCase());
          }
          throw error;
        }
        setUser(data.user);
        setPasswordRecoveryActive(false);
        await syncUserProfile(data.user, preferredRole);
        if (data.user && isSupabaseUserVerified(data.user)) {
          setAuthNotice('Login successful! Welcome back to ClarityFlow.');
        }
      } catch (err) {
        writeStoredPreferredRole(undefined);
        const msg = mapSupabaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [syncUserProfile],
  );

  const registerWithEmail = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
      preferredRole: PortalRole = 'freelancer',
    ) => {
      setAuthError(null);
      setAuthNotice(null);

      const trimmedName = fullName.trim();
      if (!trimmedName || trimmedName.length > 120) {
        const nameErr = 'Please enter your name (1–120 characters).';
        setAuthError(nameErr);
        throw new Error(nameErr);
      }
      const emailErr = validateEmailAddress(email);
      if (emailErr) {
        setAuthError(emailErr);
        throw new Error(emailErr);
      }
      const pwErr = validatePasswordStrength(password);
      if (pwErr) {
        setAuthError(pwErr);
        throw new Error(pwErr);
      }

      writeStoredPreferredRole(preferredRole);
      try {
        const client = requireSupabaseClient();
        const normalizedEmail = email.trim().toLowerCase();
        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              full_name: trimmedName,
              portal_role: preferredRole,
            },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;

        // Supabase returns empty identities array when email already exists and confirmation is required
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new Error(
            'Account already registered. An account with this email already exists — try signing in or resetting your password.',
          );
        }

        setUser(data.user);
        if (data.user && isSupabaseUserVerified(data.user) && data.session) {
          await syncUserProfile(data.user, preferredRole);
          setAuthNotice('Account created and verified! Welcome to ClarityFlow.');
        } else {
          setPendingVerificationEmail(normalizedEmail);
          setResendCooldownSeconds(startCooldownStorage(RESEND_COOLDOWN_KEY));
          setAuthNotice(
            `Check your email! We sent a verification link to ${normalizedEmail}.`,
          );
        }
      } catch (err) {
        writeStoredPreferredRole(undefined);
        const msg = mapSupabaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [syncUserProfile],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);

    const emailErr = validateEmailAddress(email);
    if (emailErr) {
      setAuthError(emailErr);
      throw new Error(emailErr);
    }

    const remaining = readCooldownRemaining(RESET_COOLDOWN_KEY);
    if (remaining > 0) {
      setResetCooldownSeconds(remaining);
      const waitMsg = `Please wait ${remaining}s before requesting another password reset email.`;
      setAuthError(waitMsg);
      throw new Error(waitMsg);
    }

    try {
      const client = requireSupabaseClient();
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setResetCooldownSeconds(startCooldownStorage(RESET_COOLDOWN_KEY));
      setAuthNotice(
        'Password reset email sent. If an account exists for that email address, check your inbox for the reset link.',
      );
    } catch (err) {
      const msg = mapSupabaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const updatePassword = useCallback(
    async (newPassword: string) => {
      setAuthError(null);
      setAuthNotice(null);

      const pwErr = validatePasswordStrength(newPassword);
      if (pwErr) {
        setAuthError(pwErr);
        throw new Error(pwErr);
      }

      try {
        const client = requireSupabaseClient();
        const { data, error } = await client.auth.updateUser({
          password: newPassword,
        });
        if (error) throw error;

        setPasswordRecoveryActive(false);
        const updatedUser = data.user ?? null;
        if (updatedUser) {
          setUser(updatedUser);
          await syncUserProfile(updatedUser);
        }
        setAuthCallbackRouteTarget('workspace');
        setAuthNotice('Password updated successfully.');
      } catch (err) {
        const msg = mapSupabaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [syncUserProfile],
  );

  const cancelPasswordRecovery = useCallback(async () => {
    setPasswordRecoveryActive(false);
    setAuthError(null);
    setAuthNotice(null);
    intentionalLogoutRef.current = true;
    hadActiveSessionRef.current = false;
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
  }, []);

  const resendVerificationEmail = useCallback(
    async (emailOverride?: string) => {
      const targetEmail = (emailOverride || pendingVerificationEmail || user?.email || '').trim();
      const emailErr = validateEmailAddress(targetEmail);
      if (emailErr) {
        setAuthError(emailErr);
        throw new Error(emailErr);
      }

      const remaining = readCooldownRemaining(RESEND_COOLDOWN_KEY);
      if (remaining > 0) {
        setResendCooldownSeconds(remaining);
        const waitMsg = `Please wait ${remaining}s before requesting another verification email.`;
        setAuthError(waitMsg);
        throw new Error(waitMsg);
      }

      setAuthError(null);
      try {
        const client = requireSupabaseClient();
        const { error } = await client.auth.resend({
          type: 'signup',
          email: targetEmail,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        setResendCooldownSeconds(startCooldownStorage(RESEND_COOLDOWN_KEY));
        setAuthNotice(
          'Check your email. If an unverified account exists for that email, a fresh verification link has been sent.',
        );
      } catch (err) {
        const msg = mapSupabaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [pendingVerificationEmail, user?.email],
  );

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!supabase) return false;
    const { data, error } = await supabase.auth.refreshSession();
    const refreshedUser = !error ? data.user : (await supabase.auth.getUser()).data.user;
    if (refreshedUser) {
      setUser(refreshedUser);
      if (isSupabaseUserVerified(refreshedUser)) {
        setPendingVerificationEmail(null);
        await syncUserProfile(refreshedUser, readStoredPreferredRole());
        setAuthNotice('Verification successful! Your ClarityFlow account is active.');
        return true;
      }
    }
    return false;
  }, [syncUserProfile]);

  const saveProfileSettings = useCallback(
    async (updates: UserProfileUpdateInput) => {
      if (!user) return;
      await updateUserProfile(user.id, updates);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              ...updates,
              skills:
                updates.skills !== undefined
                  ? updates.skills.map((s) => s.trim()).filter(Boolean).slice(0, 20)
                  : prev.skills,
            }
          : prev,
      );
    },
    [user],
  );

  const switchPortalRole = useCallback(
    async (nextRole: PortalRole) => {
      if (!user) return;
      await updateUserProfile(user.id, { portalRole: nextRole });
      setProfile((prev) => (prev ? { ...prev, portalRole: nextRole } : prev));
    },
    [user],
  );

  const logout = useCallback(async () => {
    intentionalLogoutRef.current = true;
    hadActiveSessionRef.current = false;
    setAuthError(null);
    setAuthNotice(null);
    setPendingVerificationEmail(null);
    setPasswordRecoveryActive(false);
    setAuthCallbackRouteTarget(null);
    writeStoredPreferredRole(undefined);
    setOAuthPendingFlag(false);
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        emailVerified: isSupabaseUserVerified(user),
        pendingVerificationEmail,
        passwordRecoveryActive,
        authCallbackRouteTarget,
        authError,
        authNotice,
        resendCooldownSeconds,
        resetCooldownSeconds,
        supabaseConfigured: isSupabaseConfigured,
        clearAuthError,
        clearAuthNotice,
        consumeAuthCallbackRouteTarget,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        requestPasswordReset,
        updatePassword,
        cancelPasswordRecovery,
        resendVerificationEmail,
        refreshVerificationStatus,
        saveProfileSettings,
        switchPortalRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
