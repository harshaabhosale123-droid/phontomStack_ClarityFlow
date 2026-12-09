import { ArrowLeft } from 'lucide-react';
import { PublicHeader } from '../../components/PublicHeader';
import { ScrollParallaxGlow, ScrollReveal } from '../../components/ScrollAnimations';
import { StatusTag } from '../../components/StatusTag';

interface StyleGuidePageProps {
  isAuthenticated: boolean;
  onBackHome: (sectionId?: string) => void;
  onPrimaryAction: () => void;
}

const COLOR_TOKENS = [
  { name: 'Canvas Background', hex: '#071321', varName: '--cf-bg-main' },
  { name: 'Header Surface', hex: '#101E30', varName: '--cf-bg-header' },
  { name: 'Primary Card', hex: '#15263B', varName: '--cf-bg-card' },
  { name: 'Secondary Surface', hex: '#192C42', varName: '--cf-bg-card-secondary' },
  { name: 'Primary Cyan', hex: '#42DDF2', varName: '--cf-cyan' },
  { name: 'Secondary Purple', hex: '#A18BFF', varName: '--cf-purple' },
];

export function StyleGuidePage({
  isAuthenticated,
  onBackHome,
  onPrimaryAction,
}: StyleGuidePageProps) {
  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col">
      <PublicHeader
        isAuthenticated={isAuthenticated}
        onNavigateHome={onBackHome}
        onPrimaryAction={onPrimaryAction}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-12 space-y-10 relative">
        <ScrollParallaxGlow />
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onBackHome('home')}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to ClarityFlow Home</span>
          </button>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-white">
            ClarityFlow Style Guide
          </h1>
          <p className="text-sm text-[#AAB9CC] max-w-2xl">
            Centralized color variables, typography pairings, interactive button primitives, and
            semantic classification tokens defined in <span className="font-mono-data">src/index.css</span>.
          </p>
        </div>

        {/* Color Tokens */}
        <ScrollReveal>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-white">01. Color Palette &amp; CSS Tokens</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {COLOR_TOKENS.map((c) => (
                <div key={c.hex} className="cf-card cf-glass-interactive rounded-2xl p-4 flex items-center gap-4">
                  <div
                    className="w-12 h-12 rounded-xl border border-slate-400/25 shrink-0"
                    style={{ backgroundColor: c.hex }}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">{c.name}</div>
                    <div className="font-mono-data text-xs text-[#42DDF2]">{c.hex}</div>
                    <div className="font-mono-data text-[11px] text-[#AAB9CC]">{c.varName}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </ScrollReveal>

        {/* Typography Scale */}
        <ScrollReveal delay={0.04}>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-white">02. Typography Hierarchy (2+1 Rule)</h2>
            <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-5">
              <div className="space-y-1">
                <div className="text-xs text-[#AAB9CC]">Display Serif · Playfair Display</div>
                <div className="font-serif-display text-3xl sm:text-4xl font-bold text-white">
                  From Confusion to <span className="text-[#42DDF2]">Clarity</span>
                </div>
              </div>
              <div className="space-y-1 pt-4 border-t border-slate-400/15">
                <div className="text-xs text-[#AAB9CC]">Interface Sans · Plus Jakarta Sans</div>
                <div className="text-base text-slate-200 leading-relaxed max-w-2xl">
                  ClarityFlow enforces clean readability across dashboards, brief editors, and scope
                  comparison tables with high-contrast slate surfaces.
                </div>
              </div>
              <div className="space-y-1 pt-4 border-t border-slate-400/15">
                <div className="text-xs text-[#AAB9CC]">Tabular Data · JetBrains Mono</div>
                <div className="font-mono-data text-sm text-[#42DDF2]">
                  REQ-01 · v2 · 1,440px · 2026-12-09
                </div>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* Controls & Semantic States */}
        <ScrollReveal delay={0.06}>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-white">
              03. Controls, Cards &amp; Semantic Tags
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-semibold text-white">Glossy &amp; Glass Button Primitives</h3>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="cf-cyan-btn px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                    Primary Gloss CTA
                  </button>
                  <button
                    type="button"
                    className="cf-glass-btn px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                  >
                    Frosted Glass Action
                  </button>
                  <button
                    type="button"
                    disabled
                    className="px-4 py-2 rounded-xl text-xs font-medium bg-[#192C42]/70 border border-slate-400/15 text-[#AAB9CC] opacity-70 cursor-not-allowed"
                  >
                    Disabled / Coming Soon
                  </button>
                </div>
              </div>

              <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-semibold text-white">Semantic Classification States</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusTag label="CONFIRMED" tone="emerald" />
                  <StatusTag label="UNCLEAR" tone="amber" />
                  <StatusTag label="MISSING" tone="rose" />
                  <StatusTag label="CONDITIONAL" tone="purple" />
                  <StatusTag label="QUOTE VERIFIED" tone="cyan" />
                </div>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* Glass Motion & Specular Surfaces */}
        <ScrollReveal>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-white">04. Frosted Glass &amp; Motion Primitives</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="cf-card cf-glass-interactive cf-gloss-sheen rounded-2xl p-6 space-y-2">
                <div className="text-xs font-medium text-[#42DDF2]">cf-card · cf-gloss-sheen</div>
                <h3 className="text-base font-semibold text-white">Specular Sweeping Surface</h3>
                <p className="text-xs text-[#AAB9CC] leading-relaxed">
                  Uses backdrop blur saturation, subtle upper specular hairline light, and GPU
                  compositor transforms disabled automatically under reduced motion.
                </p>
              </div>
              <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-3">
                <div className="text-xs font-medium text-[#A18BFF]">cf-glass-bar</div>
                <h3 className="text-base font-semibold text-white">Luminous Data Bar</h3>
                <div className="h-3 w-full rounded-full bg-[#071321]/85 border border-white/10 overflow-hidden">
                  <div
                    className="cf-glass-bar h-full rounded-full w-3/4"
                    style={{
                      background: 'linear-gradient(90deg, #42DDF2CC 0%, #42DDF2 100%)',
                    }}
                  />
                </div>
              </div>
            </div>
          </section>
        </ScrollReveal>
      </main>
    </div>
  );
}
