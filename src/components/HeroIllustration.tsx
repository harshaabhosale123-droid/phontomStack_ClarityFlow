import { Check, Lock } from 'lucide-react';

export function HeroIllustration() {
  return (
    <div className="relative w-full max-w-[520px] mx-auto select-none" aria-label="ClarityFlow requirement verification illustration">
      {/* Soft ambient cyan & purple radial glows matching reference */}
      <div
        className="absolute -inset-6 rounded-full opacity-55 blur-3xl pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 60% 45%, rgba(66,221,242,0.24), rgba(161,139,255,0.22) 52%, transparent 78%)',
        }}
      />

      <div className="relative flex items-center justify-center py-6 sm:py-10">
        {/* Left network-node connector SVG */}
        <svg
          className="w-24 sm:w-32 h-44 shrink-0 -mr-4 z-10"
          viewBox="0 0 120 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="cf-branch" x1="0" y1="30" x2="115" y2="145" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A18BFF" />
              <stop offset="100%" stopColor="#42DDF2" />
            </linearGradient>
          </defs>
          <path d="M22 45C50 45 55 88 86 88" stroke="url(#cf-branch)" strokeWidth="4" strokeLinecap="round" />
          <path d="M18 90H86" stroke="#42DDF2" strokeWidth="4" strokeLinecap="round" />
          <path d="M22 135C50 135 55 92 86 92" stroke="url(#cf-branch)" strokeWidth="4" strokeLinecap="round" />
          <circle cx="18" cy="45" r="8" fill="#A18BFF" />
          <circle cx="14" cy="90" r="8" fill="#E2E8F0" />
          <circle cx="18" cy="135" r="8" fill="#42DDF2" />
          <circle cx="86" cy="90" r="10" fill="#071321" stroke="#42DDF2" strokeWidth="3.5" />
          <line x1="96" y1="90" x2="118" y2="90" stroke="#42DDF2" strokeWidth="3.5" strokeLinecap="round" />
        </svg>

        {/* Central tilted glass checklist document */}
        <div
          className="relative w-60 sm:w-68 rounded-2xl p-5 sm:p-6 border border-[#42DDF2]/35 bg-gradient-to-br from-[#1B3350]/90 via-[#15263B]/95 to-[#1E2346]/90 shadow-[0_24px_60px_-15px_rgba(66,221,242,0.28)] backdrop-blur-md cf-float-slow"
          style={{ transform: 'rotate(-5deg)' }}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-7 h-7 rounded-full border-2 border-[#42DDF2]/80 flex items-center justify-center text-[#42DDF2]">
              <span className="text-xs font-bold">Q</span>
            </div>
            <div className="h-2.5 w-32 rounded-full bg-white/80" />
          </div>

          <div className="space-y-3.5">
            {[
              { w: 'w-36', color: 'bg-[#42DDF2]/65' },
              { w: 'w-28', color: 'bg-[#A18BFF]/65' },
              { w: 'w-32', color: 'bg-[#42DDF2]/65' },
              { w: 'w-24', color: 'bg-slate-300/60' },
            ].map((row, idx) => (
              <div key={idx} className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-md bg-[#42DDF2]/20 border border-[#42DDF2]/50 flex items-center justify-center text-[#42DDF2] shrink-0">
                  <Check className="w-3.5 h-3.5" strokeWidth={2.75} />
                </span>
                <div className="flex-1 space-y-1.5">
                  <div className={`h-2 ${row.w} rounded-full ${row.color}`} />
                  <div className="h-1.5 w-20 rounded-full bg-white/25" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Floating callouts matching reference labels */}
        <div className="hidden sm:flex flex-col gap-5 -ml-5 z-20">
          <div className="rounded-xl bg-[#15263B]/95 border border-[#A18BFF]/40 px-3.5 py-2.5 shadow-[0_12px_30px_rgba(161,139,255,0.22)] flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#A18BFF]/20 text-[#A18BFF] flex items-center justify-center shrink-0">
              <Lock className="w-3.5 h-3.5" />
            </span>
            <div className="text-xs leading-tight">
              <div className="font-semibold text-white">Gap</div>
              <div className="text-[#AAB9CC]">Identified</div>
            </div>
          </div>

          <div className="rounded-xl bg-[#15263B]/95 border border-[#42DDF2]/40 px-3.5 py-2.5 shadow-[0_12px_30px_rgba(66,221,242,0.22)] flex items-center gap-2.5 translate-x-3">
            <span className="w-7 h-7 rounded-full bg-[#42DDF2]/20 text-[#42DDF2] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
            </span>
            <div className="text-xs leading-tight">
              <div className="font-semibold text-white">Clarity</div>
              <div className="text-[#AAB9CC]">Achieved</div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile callout labels */}
      <div className="flex sm:hidden items-center justify-center gap-3 mt-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#15263B] border border-[#A18BFF]/40 px-3 py-1.5 text-xs text-white">
          <Lock className="w-3.5 h-3.5 text-[#A18BFF]" />
          Gap Identified
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#15263B] border border-[#42DDF2]/40 px-3 py-1.5 text-xs text-white">
          <Check className="w-3.5 h-3.5 text-[#42DDF2]" />
          Clarity Achieved
        </span>
      </div>
    </div>
  );
}
