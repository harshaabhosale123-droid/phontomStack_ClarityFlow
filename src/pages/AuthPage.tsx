import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage({ onBackToLanding }: { onBackToLanding: () => void }) {
  const {
    firebaseUser,
    emailVerified,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setInfoMessage(null);
    clearAuthError();
    try {
      await loginWithGoogle();
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setInfoMessage(null);
    clearAuthError();

    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        await registerWithEmail(fullName, email, password);
        setInfoMessage('Account created. A verification email has been sent to your inbox.');
      } else {
        await requestPasswordReset(email);
        setInfoMessage('Password reset instructions have been sent if an account exists for that email.');
      }
    } catch {
      // Handled via authError
    } finally {
      setSubmitting(false);
    }
  };

  // If signed in with Email/Password but email is not yet verified
  if (firebaseUser && !emailVerified) {
    return (
      <div className="min-h-screen bg-[#071321] text-white flex items-center justify-center p-4">
        <div className="cf-card max-w-md w-full rounded-2xl p-7 space-y-5">
          <div className="flex items-center gap-3">
            <BrandMark size={28} />
            <h1 className="text-xl font-bold">Verify your email</h1>
          </div>

          <p className="text-sm text-[#AAB9CC] leading-relaxed">
            Your ClarityFlow account (<span className="text-white">{firebaseUser.email}</span>) must
            have a verified email address before writing private project records to Firestore.
          </p>

          {infoMessage && (
            <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2]">
              {infoMessage}
            </div>
          )}

          {authError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={async () => {
                setSubmitting(true);
                const verified = await refreshVerificationStatus();
                if (!verified) {
                  setInfoMessage('Email is still unverified. Click the link in your inbox, then check again.');
                }
                setSubmitting(false);
              }}
              disabled={submitting}
              className="cf-cyan-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>I&apos;ve Verified — Continue</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                setSubmitting(true);
                try {
                  await resendVerificationEmail();
                  setInfoMessage('Verification email resent.');
                } catch {
                  // surfaced via authError
                } finally {
                  setSubmitting(false);
                }
              }}
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-medium bg-[#192C42] border border-slate-400/20 hover:border-[#42DDF2]/40 transition-colors cursor-pointer"
            >
              Resend Verification Email
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="w-full py-2 text-xs text-[#AAB9CC] hover:text-white transition-colors cursor-pointer"
            >
              Sign out and use another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#AAB9CC] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to ClarityFlow Home
        </button>

        <div className="cf-card rounded-2xl p-7 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <BrandMark size={28} />
              <span className="text-lg font-bold tracking-tight">ClarityFlow</span>
            </div>
            <h1 className="text-2xl font-bold text-white">
              {mode === 'login' && 'Sign in to your workspace'}
              {mode === 'register' && 'Create your ClarityFlow account'}
              {mode === 'reset' && 'Reset your password'}
            </h1>
            <p className="text-sm text-[#AAB9CC]">
              {mode === 'login' && 'Access your briefs, scope baselines, and client proposals.'}
              {mode === 'register' && 'Start turning raw client requests into clear, verified briefs.'}
              {mode === 'reset' && 'Enter your account email to receive a password reset link.'}
            </p>
          </div>

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-white text-[#071321] font-semibold text-sm hover:bg-slate-100 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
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
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-400/20" />
                <span className="shrink-0 mx-3 text-xs text-[#AAB9CC]">or use email</span>
                <div className="flex-grow border-t border-slate-400/20" />
              </div>
            </>
          )}

          {authError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300 leading-relaxed">
              {authError}
            </div>
          )}

          {infoMessage && (
            <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2] leading-relaxed">
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl bg-[#192C42] border border-slate-400/20 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#42DDF2]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#AAB9CC] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#AAB9CC] absolute left-3.5 top-3" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                  className="w-full rounded-xl bg-[#192C42] border border-slate-400/20 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#42DDF2]"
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
                    className="w-full rounded-xl bg-[#192C42] border border-slate-400/20 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#42DDF2]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="cf-cyan-btn w-full py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'login' && 'Sign In'}
                {mode === 'register' && 'Create Account'}
                {mode === 'reset' && 'Send Reset Link'}
              </span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-400/15 text-xs text-[#AAB9CC]">
            {mode === 'login' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setInfoMessage(null);
                    setMode('register');
                  }}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Need an account? Sign up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setInfoMessage(null);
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
                  clearAuthError();
                  setInfoMessage(null);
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
                  clearAuthError();
                  setInfoMessage(null);
                  setMode('login');
                }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
