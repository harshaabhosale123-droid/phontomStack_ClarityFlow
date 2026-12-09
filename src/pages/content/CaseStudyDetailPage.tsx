import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { PublicHeader } from '../../components/PublicHeader';
import { ScrollParallaxGlow, ScrollReveal } from '../../components/ScrollAnimations';
import { StatusTag } from '../../components/StatusTag';
import { CASE_STUDY_CATALOG, type CaseStudyItem } from '../../shared/contentCatalog';

interface CaseStudyDetailPageProps {
  caseStudy: CaseStudyItem;
  isAuthenticated: boolean;
  onBackHome: (sectionId?: string) => void;
  onPrimaryAction: () => void;
  onSelectCaseStudy: (slug: string) => void;
}

export function CaseStudyDetailPage({
  caseStudy,
  isAuthenticated,
  onBackHome,
  onPrimaryAction,
  onSelectCaseStudy,
}: CaseStudyDetailPageProps) {
  const related = CASE_STUDY_CATALOG.filter((c) => c.slug !== caseStudy.slug);

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col">
      <PublicHeader
        isAuthenticated={isAuthenticated}
        onNavigateHome={onBackHome}
        onPrimaryAction={onPrimaryAction}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-12 space-y-10 relative">
        <ScrollParallaxGlow />
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => onBackHome('case-studies')}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Scenarios &amp; Case Studies</span>
          </button>

          <div className="text-xs text-[#AAB9CC]">
            <span className="text-[#42DDF2] font-medium">{caseStudy.category}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{caseStudy.scenarioLabel}</span>
          </div>

          <h1 className="font-serif-display text-3xl sm:text-5xl font-bold text-white [text-wrap:balance]">
            {caseStudy.title}
          </h1>

          <p className="text-base text-[#AAB9CC] leading-relaxed">{caseStudy.summary}</p>
        </div>

        <ScrollReveal>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Confirmed', caseStudy.breakdown.confirmed],
              ['Unclear', caseStudy.breakdown.unclear],
              ['Missing', caseStudy.breakdown.missing],
              ['Conditional', caseStudy.breakdown.conditional],
              ['Contradictions', caseStudy.breakdown.contradictions],
            ].map(([label, val]) => (
              <div key={String(label)} className="cf-card cf-glass-interactive rounded-xl p-4">
                <div className="text-xs text-[#AAB9CC]">{label}</div>
                <div className="font-mono-data text-2xl font-bold text-white mt-1">{val}</div>
              </div>
            ))}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.04}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-white">The Discovery Challenge</h2>
              <p className="text-sm text-[#AAB9CC] leading-relaxed">{caseStudy.challenge}</p>
              <div className="cf-card-secondary rounded-xl p-4 text-xs text-slate-200 italic">
                {caseStudy.rawExcerpt}
              </div>
            </div>

            <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-white">ClarityFlow Outcome</h2>
              <p className="text-sm text-[#AAB9CC] leading-relaxed">{caseStudy.clarityOutcome}</p>
              <div className="space-y-2 pt-2">
                {caseStudy.lessons.map((lesson) => (
                  <div key={lesson} className="flex items-start gap-2 text-xs text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
                    <span>{lesson}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal>
          <div className="cf-card rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Verified Evidence &amp; Triage</h2>
            <div className="space-y-3">
              {caseStudy.keyFindings.map((f) => (
                <div key={f.label} className="cf-card-secondary rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{f.label}</span>
                    <StatusTag
                      label={f.status}
                      tone={
                        f.status === 'CONFIRMED'
                          ? 'emerald'
                          : f.status === 'NEW_SCOPE'
                            ? 'amber'
                            : 'purple'
                      }
                    />
                  </div>
                  <p className="text-xs text-[#AAB9CC]">{f.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.06}>
          <div className="cf-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-base font-semibold text-white">
                Run this workflow on your own client brief
              </div>
              <div className="text-xs text-[#AAB9CC]">
                Paste a request, verify quotations, and lock a versioned baseline.
              </div>
            </div>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>{isAuthenticated ? 'Open Workspace' : 'Start Analyzing'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </ScrollReveal>

        {related.length > 0 && (
          <ScrollReveal delay={0.08}>
            <div className="space-y-3 pt-4 border-t border-slate-400/15">
              <h3 className="text-sm font-semibold text-white">More Workflow Scenarios</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {related.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => onSelectCaseStudy(item.slug)}
                    className="cf-card cf-glass-interactive rounded-xl p-4 text-left cursor-pointer space-y-1"
                  >
                    <div className="text-xs text-[#42DDF2]">{item.category}</div>
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                  </button>
                ))}
              </div>
            </div>
          </ScrollReveal>
        )}
      </main>
    </div>
  );
}
