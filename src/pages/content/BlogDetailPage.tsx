import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { PublicHeader } from '../../components/PublicHeader';
import { ScrollParallaxGlow, ScrollReveal } from '../../components/ScrollAnimations';
import { BLOG_ARTICLES, type BlogArticleItem } from '../../shared/contentCatalog';

interface BlogDetailPageProps {
  article: BlogArticleItem;
  isAuthenticated: boolean;
  onBackHome: (sectionId?: string) => void;
  onPrimaryAction: () => void;
  onSelectArticle: (slug: string) => void;
}

export function BlogDetailPage({
  article,
  isAuthenticated,
  onBackHome,
  onPrimaryAction,
  onSelectArticle,
}: BlogDetailPageProps) {
  const related = BLOG_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 2);

  return (
    <div className="min-h-screen bg-[#071321] text-white flex flex-col">
      <PublicHeader
        isAuthenticated={isAuthenticated}
        onNavigateHome={onBackHome}
        onPrimaryAction={onPrimaryAction}
      />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-8 py-12 space-y-8 relative">
        <ScrollParallaxGlow />
        <button
          type="button"
          onClick={() => onBackHome('blog')}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to All Articles</span>
        </button>

        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#AAB9CC]">
            <span className="text-[#42DDF2] font-medium">{article.category}</span>
            <span aria-hidden="true">·</span>
            <span>{article.publishedLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTime}</span>
            <span aria-hidden="true">·</span>
            <span>{article.authorRole}</span>
          </div>

          <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
            {article.title}
          </h1>

          <p className="text-base text-[#AAB9CC] leading-relaxed">{article.excerpt}</p>
        </header>

        <ScrollReveal>
          <article className="cf-card rounded-2xl p-6 sm:p-8 space-y-6">
            {article.sections.map((sec) => (
              <section key={sec.heading} className="space-y-2">
                <h2 className="text-lg font-semibold text-white">{sec.heading}</h2>
                <p className="text-sm sm:text-base text-[#AAB9CC] leading-relaxed">{sec.body}</p>
              </section>
            ))}
          </article>
        </ScrollReveal>

        <ScrollReveal delay={0.04}>
          <div className="cf-card cf-gloss-sheen rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-white">Key Takeaways</h3>
            <ul className="space-y-2">
              {article.takeaways.map((t) => (
                <li key={t} className="flex items-start gap-2.5 text-sm text-[#AAB9CC]">
                  <CheckCircle2 className="w-4 h-4 text-[#42DDF2] shrink-0 mt-0.5" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.06}>
          <div className="pt-6 border-t border-slate-400/15 space-y-3">
            <h3 className="text-sm font-semibold text-white">Continue Reading</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {related.map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => onSelectArticle(item.slug)}
                  className="cf-card cf-glass-interactive rounded-xl p-4 text-left cursor-pointer space-y-1"
                >
                  <div className="text-xs text-[#42DDF2]">
                    {item.category} · {item.readTime}
                  </div>
                  <div className="text-sm font-semibold text-white">{item.title}</div>
                </button>
              ))}
            </div>
          </div>
        </ScrollReveal>
      </main>
    </div>
  );
}
