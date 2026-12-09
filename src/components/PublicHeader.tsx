import { BrandMark } from './BrandMark';
import { ScrollProgressBar } from './ScrollAnimations';

interface PublicHeaderProps {
  isAuthenticated: boolean;
  onNavigateHome: (sectionId?: string) => void;
  onPrimaryAction: () => void;
}

export function PublicHeader({
  isAuthenticated,
  onNavigateHome,
  onPrimaryAction,
}: PublicHeaderProps) {
  return (
    <header className="sticky top-0 z-30 cf-glass-header relative">
      <ScrollProgressBar />
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigateHome('home')}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandMark size={28} />
          <span>ClarityFlow</span>
        </button>

        <nav
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#AAB9CC]"
          aria-label="Primary navigation"
        >
          <button
            type="button"
            onClick={() => onNavigateHome('home')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('how-it-works')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('features')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('case-studies')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Case Studies
          </button>
          <button
            type="button"
            onClick={() => onNavigateHome('pricing')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pricing
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="cf-cyan-btn px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAuthenticated ? 'Open Workspace' : 'Get Started'}
          </button>
        </div>
      </div>
    </header>
  );
}
