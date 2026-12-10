import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  emailVerified: boolean;
  pendingVerificationEmail: string | null;
  authError: string | null;
  supabaseConfigured: boolean;
  clearAuthError: () => void;
  loginWithGoogle: (preferredRole?: PortalRole) => Promise<void>;
  loginWithEmail: (email: string, password: string, preferredRole?: PortalRole) => Promise<void>;
  registerWithEmail: (
    fullName: string,
    email: string,
    password: string,
    preferredRole?: PortalRole,
  ) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: (emailOverride?: string) => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  saveProfileSettings: (updates: UserProfileUpdateInput) => Promise<void>;
  switchPortalRole: (nextRole: PortalRole) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSupabaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || 'Authentication failed.');
  const lower = msg.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address from the confirmation link in your inbox before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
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
  const [authError, setAuthError] = useState<string | null>(null);

  const inFlightSyncRef = React.useRef<Map<string, Promise<void>>>(new Map());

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

    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(mapSupabaseAuthError(error));
      }
      const nextUser = data.session?.user ?? null;
      setUser(nextUser);
      await syncUserProfile(nextUser);
      if (mounted) setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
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

  const loginWithGoogle = useCallback(
    async (preferredRole?: PortalRole) => {
      setAuthError(null);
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
        await syncUserProfile(data.user, preferredRole);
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
      writeStoredPreferredRole(preferredRole);
      try {
        const client = requireSupabaseClient();
        const normalizedEmail = email.trim();
        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              portal_role: preferredRole,
            },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        setUser(data.user);
        if (data.user && isSupabaseUserVerified(data.user) && data.session) {
          await syncUserProfile(data.user, preferredRole);
        } else {
          setPendingVerificationEmail(normalizedEmail);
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
    try {
      const client = requireSupabaseClient();
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
    } catch (err) {
      const msg = mapSupabaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const resendVerificationEmail = useCallback(
    async (emailOverride?: string) => {
      const targetEmail = (emailOverride || pendingVerificationEmail || user?.email || '').trim();
      if (!targetEmail) return;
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
    setAuthError(null);
    setPendingVerificationEmail(null);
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
        authError,
        supabaseConfigured: isSupabaseConfigured,
        clearAuthError,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        requestPasswordReset,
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
