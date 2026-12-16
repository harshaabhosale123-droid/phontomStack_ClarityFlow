import { useEffect, useState } from 'react';
import { Menu, PlusCircle, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { ScrollProgressBar } from './ScrollAnimations';

export type PublicNavItem =
  | 'home'
  | 'dashboard'
  | 'create-brief'
  | 'my-briefs'
  | 'how-it-works';

interface PublicHeaderProps {
  isAuthenticated: boolean;
  onNavigateHome: (sectionId?: string) => void;
  onPrimaryAction: () => void;
  onOpenDashboard?: () => void;
  onCreateNewBrief?: () => void;
  onOpenMyBriefs?: () => void;
  activeNav?: PublicNavItem;
}

export function PublicHeader({
  isAuthenticated,
  onNavigateHome,
  onPrimaryAction,
  onOpenDashboard,
  onCreateNewBrief,
  onOpenMyBriefs,
  activeNav = 'home',
}: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleDashboard = () => {
    setMobileOpen(false);
    if (onOpenDashboard) {
      onOpenDashboard();
    } else {
      onPrimaryAction();
    }
  };

  const handleCreateBrief = () => {
    setMobileOpen(false);
    if (onCreateNewBrief) {
      onCreateNewBrief();
    } else {
      onPrimaryAction();
    }
  };

  const handleMyBriefs = () => {
    setMobileOpen(false);
    if (onOpenMyBriefs) {
      onOpenMyBriefs();
    } else {
      onPrimaryAction();
    }
  };

  const handleHowItWorks = () => {
    setMobileOpen(false);
    onNavigateHome('how-it-works');
  };

  const navItems: {
    id: PublicNavItem;
    label: string;
    onClick: () => void;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', onClick: handleDashboard },
    { id: 'create-brief', label: 'Create New Brief', onClick: handleCreateBrief },
    { id: 'my-briefs', label: 'My Briefs', onClick: handleMyBriefs },
    { id: 'how-it-works', label: 'How It Works', onClick: handleHowItWorks },
  ];

  return (
    <header className="sticky top-0 z-30 cf-glass-header relative">
      <ScrollProgressBar />
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigateHome('home');
          }}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandMark size={28} />
          <span>ClarityFlow</span>
        </button>

        <nav
          className="hidden md:flex items-center gap-1.5 text-sm font-medium"
          aria-label="Primary navigation"
        >
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={item.onClick}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#42DDF2] bg-[#42DDF2]/12'
                    : 'text-[#AAB9CC] hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCreateBrief}
            className="cf-cyan-btn hidden sm:inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Create New Brief</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2.5 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#AAB9CC] hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-white/10 bg-[#0B192B]/95 backdrop-blur-xl px-4 py-3 space-y-1.5"
        >
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={item.onClick}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#42DDF2]/15 text-[#42DDF2] border border-[#42DDF2]/40'
                    : 'text-[#AAB9CC] hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleCreateBrief}
              className="cf-cyan-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create New Brief</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
