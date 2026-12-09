import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { formatFriendlyFirestoreError } from '../lib/firestoreError';
import {
  getOrCreateUserProfile,
  updateUserProfile,
  type UserProfileUpdateInput,
} from '../lib/firestoreService';
import type { PortalRole, UserProfile } from '../shared/types';

const PREFERRED_ROLE_KEY = 'cf_preferred_portal_role';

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

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  emailVerified: boolean;
  authError: string | null;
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
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  saveProfileSettings: (updates: UserProfileUpdateInput) => Promise<void>;
  switchPortalRole: (nextRole: PortalRole) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup request interrupted Google Sign-In. Please close any open sign-in windows and click once to try again.';
    case 'auth/popup-blocked':
      return 'Google Sign-In popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completion.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication > Sign-in method, or sign in with Google.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const inFlightSyncRef = React.useRef<Map<string, Promise<void>>>(new Map());
  const googlePopupInFlightRef = React.useRef<Promise<void> | null>(null);

  const syncUserProfile = useCallback(async (user: User | null, preferredRole?: PortalRole) => {
    if (!user) {
      setProfile(null);
      return;
    }
    if (!user.emailVerified) {
      setProfile(null);
      return;
    }

    const effectivePreferredRole = preferredRole ?? readStoredPreferredRole();
    const syncKey = `${user.uid}:${effectivePreferredRole || 'default'}`;

    const existingPromise = inFlightSyncRef.current.get(syncKey);
    if (existingPromise) {
      await existingPromise;
      return;
    }

    const syncTask = (async () => {
      try {
        const fallbackName =
          user.displayName ||
          user.email?.split('@')[0] ||
          (effectivePreferredRole === 'client' ? 'Client' : 'Freelancer');
        const p = await getOrCreateUserProfile({
          uid: user.uid,
          fullName: fallbackName,
          email: user.email || '',
          profileImage: user.photoURL || '',
          preferredRole: effectivePreferredRole,
        });
        writeStoredPreferredRole(undefined);
        setProfile(p);
      } catch (err) {
        setAuthError(formatFriendlyFirestoreError(err));
      } finally {
        inFlightSyncRef.current.delete(syncKey);
      }
    })();

    inFlightSyncRef.current.set(syncKey, syncTask);
    await syncTask;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await syncUserProfile(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const loginWithGoogle = useCallback(
    async (preferredRole?: PortalRole) => {
      if (googlePopupInFlightRef.current) {
        await googlePopupInFlightRef.current;
        return;
      }

      setAuthError(null);
      if (preferredRole) writeStoredPreferredRole(preferredRole);

      const signInTask = (async () => {
        try {
          const cred = await signInWithPopup(auth, googleProvider);
          await syncUserProfile(cred.user, preferredRole);
        } catch (err) {
          writeStoredPreferredRole(undefined);
          const msg = mapFirebaseAuthError(err);
          setAuthError(msg);
          throw new Error(msg);
        } finally {
          googlePopupInFlightRef.current = null;
        }
      })();

      googlePopupInFlightRef.current = signInTask;
      await signInTask;
    },
    [syncUserProfile],
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string, preferredRole?: PortalRole) => {
      setAuthError(null);
      if (preferredRole) writeStoredPreferredRole(preferredRole);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await syncUserProfile(cred.user, preferredRole);
      } catch (err) {
        writeStoredPreferredRole(undefined);
        const msg = mapFirebaseAuthError(err);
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
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user);
        setFirebaseUser(cred.user);
      } catch (err) {
        writeStoredPreferredRole(undefined);
        const msg = mapFirebaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed);
    if (refreshed.emailVerified) {
      await syncUserProfile(refreshed, readStoredPreferredRole());
      return true;
    }
    return false;
  }, [syncUserProfile]);

  const saveProfileSettings = useCallback(
    async (updates: UserProfileUpdateInput) => {
      if (!firebaseUser) return;
      await updateUserProfile(firebaseUser.uid, updates);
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
    [firebaseUser],
  );

  const switchPortalRole = useCallback(
    async (nextRole: PortalRole) => {
      if (!firebaseUser) return;
      await updateUserProfile(firebaseUser.uid, { portalRole: nextRole });
      setProfile((prev) => (prev ? { ...prev, portalRole: nextRole } : prev));
    },
    [firebaseUser],
  );

  const logout = useCallback(async () => {
    setAuthError(null);
    writeStoredPreferredRole(undefined);
    await signOut(auth);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        emailVerified: Boolean(firebaseUser?.emailVerified),
        authError,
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
