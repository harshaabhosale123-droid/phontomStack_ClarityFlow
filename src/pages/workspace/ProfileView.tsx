import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Save,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { StatusTag } from '../../components/StatusTag';
import { getSupabaseUserDisplayName, useAuth } from '../../context/AuthContext';
import { formatFriendlySupabaseError } from '../../lib/supabaseError';
import type { AccountType, FreelancerAvailability } from '../../shared/types';

export function ProfileView({
  projectCount,
  clientCount,
}: {
  projectCount: number;
  clientCount: number;
}) {
  const { profile, user, saveProfileSettings, switchPortalRole } = useAuth();

  const [fullName, setFullName] = useState(
    profile?.fullName || getSupabaseUserDisplayName(user) || '',
  );
  const [accountType, setAccountType] = useState<AccountType>(
    profile?.accountType || 'freelancer',
  );
  const [headline, setHeadline] = useState(profile?.headline || '');
  const [specialty, setSpecialty] = useState(profile?.specialty || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [location, setLocation] = useState(profile?.location || '');
  const [hourlyRate, setHourlyRate] = useState(profile?.hourlyRate || '');
  const [companyName, setCompanyName] = useState(profile?.companyName || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile?.portfolioUrl || '');
  const [profileImage, setProfileImage] = useState(profile?.profileImage || '');
  const [availability, setAvailability] = useState<FreelancerAvailability>(
    profile?.availability || 'available',
  );
  const [skills, setSkills] = useState<string[]>(profile?.skills || []);
  const [skillInput, setSkillInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setAccountType(profile.accountType || 'freelancer');
      setHeadline(profile.headline || '');
      setSpecialty(profile.specialty || '');
      setBio(profile.bio || '');
      setLocation(profile.location || '');
      setHourlyRate(profile.hourlyRate || '');
      setCompanyName(profile.companyName || '');
      setPortfolioUrl(profile.portfolioUrl || '');
      setProfileImage(profile.profileImage || '');
      setAvailability(profile.availability || 'available');
      setSkills(profile.skills || []);
    }
  }, [profile]);

  const addSkill = () => {
    const trimmed = skillInput.trim().slice(0, 48);
    if (!trimmed || skills.length >= 20) return;
    if (!skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSkills((prev) => [...prev, trimmed]);
    }
    setSkillInput('');
  };

  const removeSkill = (target: string) => {
    setSkills((prev) => prev.filter((s) => s !== target));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await saveProfileSettings({
        fullName,
        accountType,
        headline,
        specialty,
        bio,
        location,
        hourlyRate,
        companyName,
        portfolioUrl,
        profileImage,
        availability,
        skills,
      });
      setMessage('Freelancer profile saved and synced to shared client cards.');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchToClient = async () => {
    setSwitchingRole(true);
    setError(null);
    try {
      await switchPortalRole('client');
    } catch (err) {
      setError(formatFriendlySupabaseError(err));
      setSwitchingRole(false);
    }
  };

  const initials = (fullName || 'CF')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Freelancer Profile</h2>
          <p className="text-sm text-[#AAB9CC]">
            Customize the professional identity clients see on shared briefs, proposals, and mail
            dispatches.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSwitchToClient()}
          disabled={switchingRole}
          className="cf-glass-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer self-start sm:self-auto"
        >
          {switchingRole ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ArrowRightLeft className="w-3.5 h-3.5 text-[#A18BFF]" />
          )}
          <span>Open Client Portal View</span>
        </button>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Frosted Glass Client-Facing Preview Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="lg:col-span-4 space-y-4"
        >
          <div className="cf-card cf-glass-interactive cf-gloss-sheen rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono-data text-[#42DDF2]">
                CLIENT-FACING CARD PREVIEW
              </span>
              <StatusTag
                label={availability.toUpperCase()}
                tone={
                  availability === 'available'
                    ? 'emerald'
                    : availability === 'limited'
                      ? 'amber'
                      : 'rose'
                }
              />
            </div>

            <div className="flex items-center gap-3.5">
              {profileImage ? (
                <img
                  src={profileImage}
                  alt={fullName || 'Freelancer avatar'}
                  className="w-14 h-14 rounded-2xl object-cover border border-[#42DDF2]/40 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#42DDF2]/30 to-[#A18BFF]/30 border border-white/20 flex items-center justify-center text-base font-bold text-white shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-bold text-white truncate">
                    {fullName || 'Your Name'}
                  </h3>
                  <BadgeCheck className="w-4 h-4 text-[#42DDF2] shrink-0" />
                </div>
                <p className="text-xs text-[#42DDF2] truncate">
                  {specialty || accountType.toUpperCase()}
                </p>
                {companyName && <p className="text-[11px] text-[#AAB9CC] truncate">{companyName}</p>}
              </div>
            </div>

            <p className="text-sm font-medium text-white leading-snug">
              {headline || 'Add a concise headline describing how you turn vague ideas into reliable software.'}
            </p>

            {bio && <p className="text-xs text-[#AAB9CC] leading-relaxed">{bio}</p>}

            <div className="space-y-2 text-xs text-[#AAB9CC] pt-3 border-t border-white/10">
              {location && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#42DDF2]" />
                  <span>{location}</span>
                </div>
              )}
              {hourlyRate && (
                <div className="flex items-center gap-2">
                  <Briefcase className="w-3.5 h-3.5 text-[#A18BFF]" />
                  <span>Reference Rate: {hourlyRate}</span>
                </div>
              )}
              {portfolioUrl && (
                <div className="flex items-center gap-2 truncate">
                  <Globe className="w-3.5 h-3.5 text-[#42DDF2] shrink-0" />
                  <span className="truncate text-white">{portfolioUrl}</span>
                </div>
              )}
            </div>

            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2.5 py-1 rounded-lg text-[11px] bg-[#071321]/70 border border-white/15 text-slate-200"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/10">
              <div className="cf-card-secondary rounded-xl p-3">
                <div className="text-[11px] text-[#AAB9CC]">Projects Managed</div>
                <div className="font-mono-data text-lg font-bold text-white">{projectCount}</div>
              </div>
              <div className="cf-card-secondary rounded-xl p-3">
                <div className="text-[11px] text-[#AAB9CC]">Active Clients</div>
                <div className="font-mono-data text-lg font-bold text-[#42DDF2]">{clientCount}</div>
              </div>
            </div>
          </div>

          <div className="cf-card rounded-2xl p-4 flex items-start gap-2.5 text-xs text-[#AAB9CC]">
            <UserCheck className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
            <span>
              Your private account email and plan tier stay hidden inside your private{' '}
              <span className="font-mono-data text-white">users</span> record and are never exposed
              publicly.
            </span>
          </div>
        </motion.div>

        {/* Freelancer Profile Editor Form */}
        <motion.form
          onSubmit={handleSave}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06 }}
          className="lg:col-span-8 cf-card rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Professional Details &amp; Bio</h3>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#42DDF2]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Synced to Client Brief Cards</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Display Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Workspace Role</label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              >
                <option value="freelancer">Independent Freelancer</option>
                <option value="consultant">Technical Consultant</option>
                <option value="agency">Digital Agency / Studio</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-[#AAB9CC] mb-1">Professional Headline</label>
              <input
                type="text"
                maxLength={160}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Full-Stack React & SaaS Product Architect helping founders ship clearly scoped MVPs"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Primary Specialty</label>
              <input
                type="text"
                maxLength={120}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="e.g. SaaS UI/UX & TypeScript Engineering"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Studio / Brand Name</label>
              <input
                type="text"
                maxLength={120}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Northstar Digital Studio"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Location / Timezone</label>
              <input
                type="text"
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Austin, TX (CST / UTC-6)"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Availability Status</label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as FreelancerAvailability)}
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white"
              >
                <option value="available">Available for New Briefs</option>
                <option value="limited">Limited Availability</option>
                <option value="booked">Booked Through Current Sprint</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">
                Reference Rate (optional)
              </label>
              <input
                type="text"
                maxLength={60}
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="e.g. $95/hr or Project-Based"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-[#AAB9CC] mb-1">Portfolio URL</label>
              <input
                type="text"
                maxLength={500}
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://yourportfolio.dev"
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-[#AAB9CC] mb-1">Avatar Image URL (optional)</label>
              <input
                type="text"
                maxLength={500}
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="https://..."
                className="cf-glass-input w-full rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-[#AAB9CC] mb-1">Freelancer Bio</label>
              <textarea
                rows={4}
                maxLength={2000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Describe your process, communication cadence, and how you partner with clients..."
                className="cf-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            {/* Skills Tags Manager */}
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs text-[#AAB9CC]">Core Skills &amp; Stack (up to 20)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={48}
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Add a skill (e.g. TypeScript, Figma, Supabase) and press Enter"
                  className="cf-glass-input flex-1 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="cf-glass-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#42DDF2]" />
                  <span>Add</span>
                </button>
              </div>

              {skills.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs bg-[#192C42]/80 border border-[#42DDF2]/30 text-white"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => removeSkill(skill)}
                        className="text-[#AAB9CC] hover:text-rose-300 cursor-pointer"
                        aria-label={`Remove ${skill}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div className="flex items-center gap-2 text-xs text-[#AAB9CC]">
              <CheckCircle2 className="w-4 h-4 text-[#42DDF2]" />
              <span>Ready for client portal handoff</span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Freelancer Profile</span>
            </button>
          </div>
        </motion.form>
      </div>
    </div>
  );
}
