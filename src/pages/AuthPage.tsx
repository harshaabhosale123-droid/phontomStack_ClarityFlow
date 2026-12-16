import React, { useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BrandMark } from '../components/BrandMark';
import {
  useAuth,
  validateEmailAddress,
  validatePasswordStrength,
} from '../context/AuthContext';
import type { PortalRole } from '../shared/types';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage({
  onBackToLanding,
  initialRole = 'freelancer',
  nextDestinationLabel = null,
}: {
  onBackToLanding: () => void;
  initialRole?: PortalRole;
  nextDestinationLabel?: string | null;
}) {
  const {
    user,
    emailVerified,
    pendingVerificationEmail,
    passwordRecoveryActive,
    supabaseConfigured,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    updatePassword,
    cancelPasswordRecovery,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
    authError,
    authNotice,
    resendCooldownSeconds,
    resetCooldownSeconds,
    clearAuthError,
    clearAuthNotice,
  } = useAuth();

  const [portalRole, setPortalRole] = useState<PortalRole>(initialRole);
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [showOAuthGuide, setShowOAuthGuide] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard write failures
    }
  };

  const resetFormMessages = () => {
    clearAuthError();
    clearAuthNotice();
    setLocalError(null);
    setInfoMessage(null);
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    resetFormMessages();
    try {
      await loginWithGoogle(portalRole);
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    resetFormMessages();

    try {
      if (mode === 'login') {
        await loginWithEmail(email, password, portalRole);
      } else if (mode === 'register') {
        await registerWithEmail(fullName, email, password, portalRole);
      } else {
        await requestPasswordReset(email);
      }
    } catch {
      // Handled via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) {
      setLocalError(pwErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Passwords do not match. Please enter the same password in both fields.');
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      // Handled via authError
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError = localError || authError;
  const displayedNotice = authNotice || infoMessage;

  // Password recovery completion screen (after clicking reset link in email)
  if (passwordRecoveryActive) {
    return (
      <div className="min-h-screen bg-[#071321] text-white flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="cf-card cf-gloss-sheen max-w-md w-full rounded-2xl p-7 space-y-5"
        >
          <div className="flex items-center gap-3">
            <BrandMark size={28} />
            <div>
              <h1 className="text-xl font-bold">Set a new password</h1>
              <p className="text-xs text-[#AAB9CC]">
                Choose a new password for {user?.email || 'your ClarityFlow account'}.
              </p>
            </div>
          </div>

          {displayedNotice && (
            <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] leading-relaxed">
              {displayedNotice}
            </div>
          )}

          {displayedError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300 leading-relaxed">
              {displayedError}
            </div>
          )}

          <form onSubmit={handlePasswordUpdateSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-new-password" className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                New Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#AAB9CC] absolute left-3.5 top-3" />
                <input
                  id="auth-new-password"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="cf-glass-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-medium text-[#AAB9CC] mb-1.5"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#AAB9CC] absolute left-3.5 top-3" />
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="cf-glass-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="cf-cyan-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Update Password</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => void cancelPasswordRecovery()}
            className="w-full py-2 text-xs text-[#AAB9CC] hover:text-white transition-colors cursor-pointer"
          >
            Cancel and return to sign in
          </button>
        </motion.div>
      </div>
    );
  }

  // If signed in or registered with Email/Password and email is not yet verified
  if ((user && !emailVerified) || pendingVerificationEmail) {
    const verificationEmail = user?.email || pendingVerificationEmail || email;
    return (
      <div className="min-h-screen bg-[#071321] text-white flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="cf-card cf-gloss-sheen max-w-md w-full rounded-2xl p-7 space-y-5"
        >
          <div className="flex items-center gap-3">
            <BrandMark size={28} />
            <h1 className="text-xl font-bold">Verify your email</h1>
          </div>

          <p className="text-sm text-[#AAB9CC] leading-relaxed">
            Your ClarityFlow {portalRole === 'client' ? 'Client Portal' : 'Freelancer'} account (
            <span className="text-white">{verificationEmail}</span>) must have a verified email
            address before accessing workspace records. Check your inbox and spam folder for the
            confirmation link.
          </p>

          {displayedNotice && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] leading-relaxed"
            >
              {displayedNotice}
            </div>
          )}

          {!supabaseConfigured && (
            <div
              role="status"
              className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 leading-relaxed"
            >
              Supabase environment variables (<code className="text-white">VITE_SUPABASE_URL</code>{' '}
              and <code className="text-white">VITE_SUPABASE_ANON_KEY</code>) are not configured yet.
            </div>
          )}

          {displayedError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300 leading-relaxed"
            >
              {displayedError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={async () => {
                setSubmitting(true);
                clearAuthError();
                const verified = await refreshVerificationStatus();
                if (!verified) {
                  setInfoMessage(
                    'Email is still unverified. Click the link in your inbox, then check again.',
                  );
                }
                setSubmitting(false);
              }}
              disabled={submitting}
              className="cf-cyan-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>I&apos;ve Verified — Continue</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                setSubmitting(true);
                setInfoMessage(null);
                try {
                  await resendVerificationEmail(verificationEmail);
                } catch {
                  // surfaced via authError
                } finally {
                  setSubmitting(false);
                }
              }}
              disabled={submitting || resendCooldownSeconds > 0}
              className="cf-glass-btn w-full py-2.5 px-4 rounded-xl text-sm font-medium text-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {resendCooldownSeconds > 0
                ? `Resend Verification Email (${resendCooldownSeconds}s)`
                : 'Resend Verification Email'}
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="w-full py-2 text-xs text-[#AAB9CC] hover:text-white transition-colors cursor-pointer"
            >
              {user ? 'Sign out and use another account' : 'Back to sign in'}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const isClient = portalRole === 'client';
  const showResendShortcut =
    Boolean(displayedError) &&
    (displayedError!.toLowerCase().includes('verify') ||
      displayedError!.toLowerCase().includes('expired') ||
      displayedError!.toLowerCase().includes('verification failed'));
  const showResetShortcut =
    mode !== 'reset' &&
    Boolean(displayedError) &&
    (displayedError!.toLowerCase().includes('already registered') ||
      displayedError!.toLowerCase().includes('expired'));

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col justify-center items-center p-4 sm:p-6 relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="cf-ambient-drift absolute -top-24 left-1/4 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-50"
          style={{
            background:
              'radial-gradient(circle, rgba(66,221,242,0.18) 0%, rgba(66,221,242,0) 70%)',
          }}
        />
        <div
          className="cf-ambient-drift absolute bottom-0 right-1/4 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(161,139,255,0.18) 0%, rgba(161,139,255,0) 70%)',
          }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg space-y-5 relative z-10"
      >
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#AAB9CC] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to ClarityFlow Home
        </button>

        <div className="cf-card cf-gloss-sheen rounded-2xl p-6 sm:p-7 space-y-6">
          {/* Brand + Portal Role Switcher */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BrandMark size={28} />
                <span className="text-lg font-bold tracking-tight">ClarityFlow</span>
              </div>
              <span className="text-[11px] font-mono-data text-[#42DDF2]">
                {isClient ? 'CLIENT PORTAL' : 'FREELANCER WORKSPACE'}
              </span>
            </div>

            {nextDestinationLabel && !isClient && (
              <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-3.5 py-2 text-xs text-[#42DDF2]">
                Sign in to continue to: <strong className="text-white">{nextDestinationLabel}</strong>
              </div>
            )}

            {/* Distinct Freelancer vs Client Login Selector */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#071321]/70 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  resetFormMessages();
                  setPortalRole('freelancer');
                }}
                className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  !isClient
                    ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'text-[#AAB9CC] hover:text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Freelancer Login</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  resetFormMessages();
                  setPortalRole('client');
                }}
                className={`relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isClient
                    ? 'bg-[#A18BFF]/20 text-[#A18BFF] border border-[#A18BFF]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'text-[#AAB9CC] hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Client Login</span>
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${portalRole}-${mode}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="space-y-1.5"
              >
                <h1 className="text-2xl font-bold text-white">
                  {mode === 'reset'
                    ? 'Reset your password'
                    : isClient
                      ? mode === 'register'
                        ? 'Create Client Portal account'
                        : 'Sign in to Client Portal'
                      : mode === 'register'
                        ? 'Create Freelancer account'
                        : 'Sign in to Freelancer Studio'}
                </h1>
                <p className="text-xs sm:text-sm text-[#AAB9CC] leading-relaxed">
                  {mode === 'reset'
                    ? 'Enter your account email to receive a password reset link.'
                    : isClient
                      ? 'Review shared project briefs, answer clarification questions, approve scope baselines, and message your freelancer.'
                      : 'Manage your freelancer profile, analyze client briefs, protect scope baselines, and dispatch client mail.'}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Role difference preview strip */}
            <div className="cf-card-secondary rounded-xl px-3.5 py-2.5 grid grid-cols-2 gap-2 text-[11px] text-[#AAB9CC]">
              {isClient ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A18BFF] shrink-0" />
                    <span>Shared Brief Review</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A18BFF] shrink-0" />
                    <span>Clarification Answers</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A18BFF] shrink-0" />
                    <span>Direct Freelancer Mail</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A18BFF] shrink-0" />
                    <span>AI Brief Helper</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
                    <span>Freelancer Profile</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
                    <span>Evidence Brief Analysis</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
                    <span>AI Scope Guard</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
                    <span>Client Mail Dispatch</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-white text-[#071321] font-semibold text-sm hover:bg-slate-100 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <div className="w-4 h-4 border-2 border-[#071321]/30 border-t-[#071321] rounded-full animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>
                  {submitting
                    ? 'Connecting with Google...'
                    : `Continue with Google as ${isClient ? 'Client' : 'Freelancer'}`}
                </span>
              </button>

              <button
                type="button"
                aria-expanded={showOAuthGuide}
                aria-controls="oauth-setup-guide"
                onClick={() => setShowOAuthGuide((prev) => !prev)}
                className="w-full text-center text-[11px] text-[#AAB9CC] hover:text-[#42DDF2] transition-colors py-0.5 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#42DDF2]" />
                <span>
                  {showOAuthGuide
                    ? 'Hide Google OAuth setup guide'
                    : 'Seeing "redirect_uri_mismatch"? Click for Google Cloud setup'}
                </span>
              </button>

              {showOAuthGuide && (
                <div
                  id="oauth-setup-guide"
                  className="rounded-xl bg-[#0B1A2C] border border-[#42DDF2]/30 p-3.5 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between text-white font-medium">
                    <span className="flex items-center gap-1.5 text-[#42DDF2]">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Google Cloud Console Setup
                    </span>
                    <span className="text-[10px] text-[#AAB9CC]">Step-by-step</span>
                  </div>
                  <p className="text-[#AAB9CC] leading-relaxed text-[11px]">
                    Google requires <strong>Supabase&apos;s callback URL</strong> in your Google Cloud OAuth Client ID, not your app&apos;s frontend URL.
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#AAB9CC]">
                      <span>1. In Google Cloud Console &rarr; Authorized redirect URIs:</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyToClipboard(
                            'https://hioouyxhmfydmlyvhnqx.supabase.co/auth/v1/callback',
                            'google_redirect',
                          )
                        }
                        className="text-[10px] text-[#42DDF2] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        {copiedKey === 'google_redirect' ? (
                          <Check className="w-3 h-3 text-[#42DDF2]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'google_redirect' ? 'Copied!' : 'Copy URI'}</span>
                      </button>
                    </div>
                    <div className="bg-[#071321] p-2 rounded-lg font-mono-data text-[11px] text-[#42DDF2] break-all border border-white/5 select-all">
                      https://hioouyxhmfydmlyvhnqx.supabase.co/auth/v1/callback
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#AAB9CC]">
                      <span>2. In Google Cloud Console &rarr; Authorized JavaScript origins:</span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyToClipboard(
                            'https://hioouyxhmfydmlyvhnqx.supabase.co',
                            'google_origin',
                          )
                        }
                        className="text-[10px] text-[#42DDF2] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        {copiedKey === 'google_origin' ? (
                          <Check className="w-3 h-3 text-[#42DDF2]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'google_origin' ? 'Copied!' : 'Copy Origin'}</span>
                      </button>
                    </div>
                    <div className="bg-[#071321] p-2 rounded-lg font-mono-data text-[11px] text-white/90 break-all border border-white/5 select-all">
                      https://hioouyxhmfydmlyvhnqx.supabase.co
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#AAB9CC]">
                      <span>3. In Supabase &rarr; URL Configuration &rarr; Site URL (replaces localhost):</span>
                      <button
                        type="button"
                        onClick={() => {
                          const origin =
                            typeof window !== 'undefined' && window.location?.origin
                              ? window.location.origin
                              : 'https://clarityflow.cv';
                          void copyToClipboard(origin, 'supabase_site_url');
                        }}
                        className="text-[10px] text-[#42DDF2] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        {copiedKey === 'supabase_site_url' ? (
                          <Check className="w-3 h-3 text-[#42DDF2]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'supabase_site_url' ? 'Copied!' : 'Copy Site URL'}</span>
                      </button>
                    </div>
                    <div className="bg-[#071321] p-2 rounded-lg font-mono-data text-[11px] text-white/90 break-all border border-white/5 select-all">
                      {typeof window !== 'undefined' && window.location?.origin
                        ? window.location.origin
                        : 'https://clarityflow.cv'}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#AAB9CC]">
                      <span>4. In Supabase &rarr; URL Configuration &rarr; Redirect URLs:</span>
                      <button
                        type="button"
                        onClick={() => {
                          const origin =
                            typeof window !== 'undefined' && window.location?.origin
                              ? window.location.origin
                              : 'https://clarityflow.cv';
                          void copyToClipboard(`${origin}/**`, 'supabase_redirect');
                        }}
                        className="text-[10px] text-[#42DDF2] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        {copiedKey === 'supabase_redirect' ? (
                          <Check className="w-3 h-3 text-[#42DDF2]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'supabase_redirect' ? 'Copied!' : 'Copy Pattern'}</span>
                      </button>
                    </div>
                    <div className="bg-[#071321] p-2 rounded-lg font-mono-data text-[11px] text-white/90 break-all border border-white/5 select-all">
                      {`${
                        typeof window !== 'undefined' && window.location?.origin
                          ? window.location.origin
                          : 'https://clarityflow.cv'
                      }/**`}
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-200">
                    <strong>Note:</strong> In Google Cloud Console OAuth consent screen, if Publishing Status is &quot;Testing&quot;, verify that your login email address is added under <strong>Test users</strong>.
                  </div>
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-400/20" />
                <span className="shrink-0 mx-3 text-xs text-[#AAB9CC]">or use email</span>
                <div className="flex-grow border-t border-slate-400/20" />
              </div>
            </>
          )}

          {!supabaseConfigured && (
            <div
              role="status"
              className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 leading-relaxed"
            >
              Supabase environment variables (<code className="text-white">VITE_SUPABASE_URL</code>{' '}
              and <code className="text-white">VITE_SUPABASE_ANON_KEY</code>) are not configured yet.
            </div>
          )}

          {displayedError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300 leading-relaxed space-y-2"
            >
              <p>{displayedError}</p>
              {(showResendShortcut || showResetShortcut) && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {showResendShortcut && (
                    <button
                      type="button"
                      disabled={submitting || resendCooldownSeconds > 0}
                      onClick={async () => {
                        const emailErr = validateEmailAddress(email);
                        if (emailErr) {
                          setLocalError('Enter your email address below first, then click Resend verification email.');
                          return;
                        }
                        setSubmitting(true);
                        setLocalError(null);
                        try {
                          await resendVerificationEmail(email);
                        } catch {
                          // surfaced via authError
                        } finally {
                          setSubmitting(false);
                        }
                      }}
                      className="text-[11px] font-semibold text-[#42DDF2] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {resendCooldownSeconds > 0
                        ? `Resend verification email (${resendCooldownSeconds}s)`
                        : 'Resend verification email'}
                    </button>
                  )}
                  {showResetShortcut && (
                    <button
                      type="button"
                      onClick={() => {
                        resetFormMessages();
                        setMode('reset');
                      }}
                      className="text-[11px] font-semibold text-white/90 hover:text-[#42DDF2] hover:underline cursor-pointer"
                    >
                      Reset password instead
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {displayedNotice && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] leading-relaxed"
            >
              {displayedNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                  {isClient ? 'Your Name / Stakeholder Name' : 'Full Name'}
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isClient ? 'Maya Lin' : 'Alex Rivera'}
                  className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                Email Address {isClient ? '(use the email your brief was shared with)' : ''}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#AAB9CC] absolute left-3.5 top-3" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isClient ? 'client@company.com' : 'you@studio.com'}
                  className="cf-glass-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#AAB9CC] absolute left-3.5 top-3" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="cf-glass-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (mode === 'reset' && resetCooldownSeconds > 0)}
              className="cf-cyan-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'login' && `Sign In as ${isClient ? 'Client' : 'Freelancer'}`}
                {mode === 'register' && `Create ${isClient ? 'Client' : 'Freelancer'} Account`}
                {mode === 'reset' &&
                  (resetCooldownSeconds > 0
                    ? `Send Reset Link (${resetCooldownSeconds}s)`
                    : 'Send Reset Link')}
              </span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-400/15 text-xs text-[#AAB9CC]">
            {mode === 'login' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    resetFormMessages();
                    setMode('register');
                  }}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Need an account? Sign up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetFormMessages();
                    setMode('reset');
                  }}
                  className="hover:text-[#42DDF2] transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </>
            )}

            {mode === 'register' && (
              <button
                type="button"
                onClick={() => {
                  resetFormMessages();
                  setMode('login');
                }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Already have an account? Sign in
              </button>
            )}

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  resetFormMessages();
                  setMode('login');
                }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
