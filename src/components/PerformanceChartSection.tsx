import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { motion } from 'motion/react';
import { CASE_STUDY_CATALOG } from '../shared/contentCatalog';
import { Scroll3DChartStage, ScrollReveal, Tilt3DGlassCard } from './ScrollAnimations';

export function PerformanceChartSection({
  onOpenCaseStudy,
}: {
  onOpenCaseStudy: (slug: string) => void;
}) {
  const [selectedSlug, setSelectedSlug] = useState(CASE_STUDY_CATALOG[0].slug);
  const [hoveredMetric, setHoveredMetric] = useState<string | null>(null);

  const active =
    CASE_STUDY_CATALOG.find((c) => c.slug === selectedSlug) || CASE_STUDY_CATALOG[0];

  const metrics = [
    { label: 'Confirmed', value: active.breakdown.confirmed, color: '#42DDF2' },
    { label: 'Unclear', value: active.breakdown.unclear, color: '#FBBF24' },
    { label: 'Missing', value: active.breakdown.missing, color: '#FB7185' },
    { label: 'Conditional', value: active.breakdown.conditional, color: '#A18BFF' },
    { label: 'Contradictions', value: active.breakdown.contradictions, color: '#38BDF8' },
  ];

  const maxValue = Math.max(...metrics.map((m) => m.value), 1);
  const totalItems = Math.max(
    metrics.reduce((acc, m) => acc + m.value, 0),
    1,
  );

  // Build SVG segmented radial ring offsets
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let runningFraction = 0;
  const ringSegments = metrics.map((m) => {
    const fraction = m.value / totalItems;
    const dashLength = Math.max(fraction * circumference - 3, 0);
    const dashOffset = -runningFraction * circumference;
    runningFraction += fraction;
    return { ...m, fraction, dashLength, dashOffset };
  });

  const focusedMetric = hoveredMetric
    ? metrics.find((m) => m.label === hoveredMetric)
    : null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
      <Scroll3DChartStage>
        <div className="cf-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#42DDF2]">
                <BarChart3 className="w-4 h-4" />
                <span>Brief Clarity Visualization</span>
              </div>
              <h2 className="text-2xl font-bold text-white">
                Requirement Classification &amp; Risk Distribution
              </h2>
              <p className="text-sm text-[#AAB9CC] max-w-2xl">
                Inspect how ClarityFlow separates confirmed commitments from ambiguities, missing
                constraints, conditional wishes, and contradictions across representative project
                scenarios.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CASE_STUDY_CATALOG.map((cs) => (
                <button
                  key={cs.slug}
                  type="button"
                  onClick={() => setSelectedSlug(cs.slug)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                    cs.slug === active.slug
                      ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'bg-white/[0.04] backdrop-blur-md text-[#AAB9CC] border border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  {cs.category}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Interactive Radial SVG Clarity Diagram */}
            <ScrollReveal direction="left" className="lg:col-span-4">
              <Tilt3DGlassCard>
                <div className="cf-card-secondary rounded-xl p-5 h-full flex flex-col items-center justify-between gap-4">
                  <div className="w-full flex items-center justify-between text-xs text-[#AAB9CC]">
                    <span>Proportion Map</span>
                    <span className="font-mono-data">{totalItems} items</span>
                  </div>

                  <div className="relative w-44 h-44 flex items-center justify-center">
                    <svg
                      viewBox="0 0 156 156"
                      className="w-full h-full -rotate-90 drop-shadow-[0_0_20px_rgba(66,221,242,0.18)]"
                      aria-label="Requirement breakdown radial chart"
                    >
                      <circle
                        cx="78"
                        cy="78"
                        r={radius}
                        fill="none"
                        stroke="rgba(148,163,184,0.12)"
                        strokeWidth="14"
                      />
                      {ringSegments.map((seg, idx) =>
                        seg.value > 0 ? (
                          <motion.circle
                            key={`${active.slug}-${seg.label}`}
                            cx="78"
                            cy="78"
                            r={radius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={hoveredMetric === seg.label ? 18 : 14}
                            strokeLinecap="round"
                            strokeDasharray={`${seg.dashLength} ${circumference}`}
                            strokeDashoffset={seg.dashOffset}
                            initial={{ opacity: 0, pathLength: 0.2 }}
                            whileInView={{ opacity: 1, pathLength: 1 }}
                            viewport={{ once: false, amount: 0.15 }}
                            transition={{
                              duration: 0.65,
                              delay: idx * 0.06,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            onMouseEnter={() => setHoveredMetric(seg.label)}
                            onMouseLeave={() => setHoveredMetric(null)}
                            className="cursor-pointer transition-[stroke-width] duration-150"
                          />
                        ) : null,
                      )}
                    </svg>

                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                      <span className="font-mono-data text-2xl font-bold text-white">
                        {focusedMetric ? focusedMetric.value : active.breakdown.confirmed}
                      </span>
                      <span className="text-[11px] text-[#AAB9CC] mt-0.5">
                        {focusedMetric ? focusedMetric.label : 'Confirmed'}
                      </span>
                    </div>
                  </div>

                  <div className="w-full grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                    {metrics.map((m) => (
                      <button
                        key={m.label}
                        type="button"
                        onMouseEnter={() => setHoveredMetric(m.label)}
                        onMouseLeave={() => setHoveredMetric(null)}
                        className="flex items-center justify-between text-left px-2 py-1 rounded-md hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 text-[#AAB9CC]">
                          <span
                            className="w-2 h-2 rounded-sm shrink-0"
                            style={{ backgroundColor: m.color }}
                          />
                          <span className="truncate">{m.label}</span>
                        </span>
                        <span className="font-mono-data text-white">{m.value}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </Tilt3DGlassCard>
            </ScrollReveal>

            {/* Interactive Glossy Bar Chart with Alternating Up/Down Entrances */}
            <ScrollReveal direction="up" delay={0.08} className="lg:col-span-5">
              <div className="cf-card-secondary rounded-xl p-5 space-y-4 h-full flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[#AAB9CC]">
                  <span className="truncate pr-2">Scenario: {active.title}</span>
                  <span className="font-mono-data shrink-0">{active.scenarioLabel}</span>
                </div>

                <div className="space-y-3.5 my-auto">
                  {metrics.map((m, idx) => {
                    const widthPct = Math.round((m.value / maxValue) * 100);
                    const isFocused = hoveredMetric === m.label;
                    return (
                      <motion.div
                        key={`${active.slug}-row-${m.label}`}
                        initial={{ opacity: 0.15, x: idx % 2 === 0 ? -18 : 18, y: idx % 2 === 0 ? 10 : -10 }}
                        whileInView={{ opacity: 1, x: 0, y: 0 }}
                        viewport={{ once: false, amount: 0.12 }}
                        transition={{
                          duration: 0.45,
                          delay: idx * 0.05,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        onMouseEnter={() => setHoveredMetric(m.label)}
                        onMouseLeave={() => setHoveredMetric(null)}
                        className={`space-y-1 rounded-lg px-2 py-1 transition-colors ${
                          isFocused ? 'bg-white/[0.05]' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white font-medium">{m.label}</span>
                          <span className="font-mono-data text-[#AAB9CC]">{m.value} items</span>
                        </div>
                        <div className="h-3 w-full rounded-full bg-[#071321]/85 border border-white/10 overflow-hidden">
                          <motion.div
                            key={`${active.slug}-${m.label}`}
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: 1 }}
                            viewport={{ once: false, amount: 0.1 }}
                            transition={{
                              duration: 0.6,
                              delay: idx * 0.06,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="cf-glass-bar h-full rounded-full origin-left"
                            style={{
                              width: `${Math.max(widthPct, 6)}%`,
                              background: `linear-gradient(90deg, ${m.color}CC 0%, ${m.color} 100%)`,
                            }}
                          />
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>

            {/* Scenario Outcome Summary */}
            <ScrollReveal direction="right" delay={0.14} className="lg:col-span-3">
              <Tilt3DGlassCard>
                <div className="cf-card-secondary cf-glass-interactive rounded-xl p-5 space-y-3 h-full flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="text-xs font-medium text-[#42DDF2]">{active.category}</div>
                    <h3 className="text-base font-semibold text-white leading-snug">
                      {active.title}
                    </h3>
                    <p className="text-xs text-[#AAB9CC] leading-relaxed">{active.clarityOutcome}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCaseStudy(active.slug)}
                    className="text-xs font-semibold text-[#42DDF2] hover:underline cursor-pointer text-left pt-2"
                  >
                    Inspect full scenario breakdown →
                  </button>
                </div>
              </Tilt3DGlassCard>
            </ScrollReveal>
          </div>
        </div>
      </Scroll3DChartStage>
    </section>
  );
}
