import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { PublicHeader } from '../../components/PublicHeader';
import { ScrollParallaxGlow, ScrollReveal } from '../../components/ScrollAnimations';
import { SERVICE_CATALOG, type ServiceCatalogItem } from '../../shared/contentCatalog';

interface ServiceDetailPageProps {
  service: ServiceCatalogItem;
  isAuthenticated: boolean;
  onBackHome: (sectionId?: string) => void;
  onPrimaryAction: () => void;
  onSelectService: (slug: string) => void;
}

export function ServiceDetailPage({
  service,
  isAuthenticated,
  onBackHome,
  onPrimaryAction,
  onSelectService,
}: ServiceDetailPageProps) {
  const otherServices = SERVICE_CATALOG.filter((s) => s.slug !== service.slug).slice(0, 3);

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col">
      <PublicHeader
        isAuthenticated={isAuthenticated}
        onNavigateHome={onBackHome}
        onPrimaryAction={onPrimaryAction}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-12 space-y-12 relative">
        <ScrollParallaxGlow />
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => onBackHome('features')}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Capabilities</span>
          </button>

          <div className="text-xs text-[#42DDF2] font-medium">
            {service.category} · ClarityFlow Capability Detail
          </div>

          <h1 className="font-serif-display text-3xl sm:text-5xl font-bold text-white [text-wrap:balance]">
            {service.title}
          </h1>

          <p className="text-base sm:text-lg text-[#AAB9CC] max-w-3xl leading-relaxed">
            {service.tagline} {service.summary}
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="cf-cyan-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <span>{isAuthenticated ? 'Launch in Workspace' : 'Try in ClarityFlow'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <div className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-3">
                <h2 className="text-lg font-semibold text-white">Problem Solved</h2>
                <p className="text-sm text-[#AAB9CC] leading-relaxed">{service.problemSolved}</p>
              </div>

              <div className="cf-card rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-semibold text-white">Execution Pipeline</h2>
                <div className="space-y-4">
                  {service.pipelineSteps.map((step, idx) => (
                    <div key={step.title} className="cf-card-secondary cf-glass-interactive rounded-xl p-4 space-y-1">
                      <div className="text-sm font-semibold text-white">
                        0{idx + 1}. {step.title}
                      </div>
                      <p className="text-xs text-[#AAB9CC] leading-relaxed">{step.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <ShieldCheck className="w-5 h-5 text-[#42DDF2]" />
                  <span>Built-In Safeguards</span>
                </div>
                <ul className="space-y-2.5 text-sm text-[#AAB9CC]">
                  {service.safeguards.map((sg) => (
                    <li key={sg} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
                      <span>{sg}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="cf-card cf-glass-interactive rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-white">Outputs &amp; Deliverables</h2>
                <ul className="space-y-2 text-sm text-slate-200">
                  {service.deliverables.map((d) => (
                    <li key={d} className="cf-card-secondary rounded-lg px-3.5 py-2.5 text-xs">
                      {d}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal>
          <div className="pt-8 border-t border-slate-400/15 space-y-4">
            <h2 className="text-base font-semibold text-white">Explore Related Capabilities</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {otherServices.map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => onSelectService(item.slug)}
                  className="cf-card cf-glass-interactive rounded-2xl p-5 text-left cursor-pointer space-y-1.5"
                >
                  <div className="text-xs text-[#42DDF2]">{item.category}</div>
                  <div className="text-sm font-semibold text-white">{item.title}</div>
                  <p className="text-xs text-[#AAB9CC] line-clamp-2">{item.summary}</p>
                </button>
              ))}
            </div>
          </div>
        </ScrollReveal>
      </main>
    </div>
  );
}
