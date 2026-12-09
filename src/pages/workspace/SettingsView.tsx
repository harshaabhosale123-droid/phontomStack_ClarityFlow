import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Save, Server } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatFriendlyFirestoreError } from '../../lib/firestoreError';
import { SAAS_PLANS } from '../../shared/plans';
import type { AccountType } from '../../shared/types';
import { StatusTag } from '../../components/StatusTag';

export function SettingsView() {
  const { profile, firebaseUser, saveProfileSettings, logout } = useAuth();

  const [fullName, setFullName] = useState(profile?.fullName || firebaseUser?.displayName || '');
  const [accountType, setAccountType] = useState<AccountType>(profile?.accountType || 'freelancer');
  const [profileImage, setProfileImage] = useState(profile?.profileImage || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<{
    geminiConfigured: boolean;
    model: string;
  } | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setAccountType(profile.accountType);
      setProfileImage(profile.profileImage || '');
    }
  }, [profile]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: { geminiConfigured?: boolean; model?: string }) => {
        setHealth({
          geminiConfigured: Boolean(data.geminiConfigured),
          model: data.model || 'gemini-4-hydrogen',
        });
      })
      .catch(() => {
        setHealth(null);
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await saveProfileSettings({ fullName, accountType, profileImage });
      setMessage('Profile settings saved to Firestore.');
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Account Settings &amp; Plans</h2>
        <p className="text-sm text-[#AAB9CC]">
          Manage your freelancer profile, inspect server AI readiness, and view configurable SaaS
          plans.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl bg-[#42DDF2]/10 border border-[#42DDF2]/30 px-4 py-3 text-xs text-[#42DDF2]">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-7 cf-card rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Profile Information</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Full Name</label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl bg-[#192C42] border border-slate-400/20 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#42DDF2]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Account Role</label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
                className="w-full rounded-xl bg-[#192C42] border border-slate-400/20 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#42DDF2]"
              >
                <option value="freelancer">Freelancer</option>
                <option value="consultant">Independent Consultant</option>
                <option value="agency">Digital Agency / PM</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#AAB9CC] mb-1">Account Email</label>
            <input
              type="email"
              disabled
              value={firebaseUser?.email || ''}
              className="w-full rounded-xl bg-[#071321]/60 border border-slate-400/15 px-3.5 py-2 text-sm text-[#AAB9CC]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#AAB9CC] mb-1">Avatar URL (optional)</label>
            <input
              type="url"
              maxLength={500}
              value={profileImage}
              onChange={(e) => setProfileImage(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl bg-[#192C42] border border-slate-400/20 px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#42DDF2]"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-[#192C42] border border-slate-400/20 text-rose-300 hover:border-rose-400/40 cursor-pointer"
            >
              Sign Out
            </button>

            <button
              type="submit"
              disabled={saving}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Profile</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 cf-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Server className="w-4 h-4 text-[#42DDF2]" />
            <span>Server AI Endpoint Status</span>
          </div>
          <p className="text-xs text-[#AAB9CC] leading-relaxed">
            All Gemini requests run exclusively on the Node server using your AI Studio Secrets
            configuration. Keys are never exposed to the browser.
          </p>
          {health ? (
            <div className="cf-card-secondary rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#AAB9CC]">Server Gemini API Key</span>
                <StatusTag
                  label={health.geminiConfigured ? 'CONFIGURED' : 'NOT SET IN SECRETS'}
                  tone={health.geminiConfigured ? 'emerald' : 'amber'}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#AAB9CC]">Active Model</span>
                <span className="font-mono-data text-white">{health.model}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#AAB9CC]">Checking server configuration...</div>
          )}
        </div>
      </div>

      {/* Configurable SaaS Plan Structure */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-white">Subscription Plans</h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {SAAS_PLANS.map((plan) => {
            const isCurrent = (profile?.plan || 'starter') === plan.id;
            return (
              <div key={plan.id} className="cf-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-base font-semibold text-white">{plan.name}</div>
                  <StatusTag
                    label={isCurrent ? 'ACTIVE TIER' : plan.billingStatus.toUpperCase()}
                    tone={isCurrent ? 'cyan' : 'slate'}
                  />
                </div>
                <div className="text-sm font-bold text-[#42DDF2]">{plan.pricingLabel}</div>
                <p className="text-xs text-[#AAB9CC]">{plan.description}</p>
                <ul className="space-y-1.5 text-xs text-slate-300 pt-2 border-t border-slate-400/15">
                  {plan.highlights.map((h) => (
                    <li key={h} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
