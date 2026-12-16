import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  FileCheck2,
  FileText,
  FolderKanban,
  Home,
  Inbox,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  PlusCircle,
  Settings,
  ShieldAlert,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark } from './BrandMark';

export type WorkspaceSection =
  | 'overview'
  | 'new-analysis'
  | 'briefs'
  | 'how-it-works'
  | 'profile'
  | 'client-requests'
  | 'projects'
  | 'clients'
  | 'scope-guard'
  | 'proposals'
  | 'mail'
  | 'settings';

interface WorkspaceShellProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onBackHome: () => void;
  onLogout: () => Promise<void>;
  userName: string;
  userEmail: string;
  unreadMailCount?: number;
  openRequestsBadgeCount?: number;
  pageTitle: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

interface SidebarNavItem {
  id: WorkspaceSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_GROUPS: { groupLabel: string; items: SidebarNavItem[] }[] = [
  {
    groupLabel: 'Main Workflow',
    items: [
      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'new-analysis', label: 'Create New Brief', icon: PlusCircle },
      { id: 'briefs', label: 'My Briefs', icon: FileCheck2 },
      { id: 'how-it-works', label: 'How It Works', icon: BookOpen },
    ],
  },
  {
    groupLabel: 'Workspace Tools',
    items: [
      { id: 'projects', label: 'Projects', icon: FolderKanban },
      { id: 'client-requests', label: 'Client Requests', icon: Inbox },
      { id: 'scope-guard', label: 'AI Scope Guard', icon: ShieldAlert },
      { id: 'proposals', label: 'Proposals', icon: FileText },
      { id: 'mail', label: 'Client Mail', icon: Mail },
      { id: 'clients', label: 'Clients', icon: Users },
    ],
  },
  {
    groupLabel: 'Account',
    items: [
      { id: 'profile', label: 'Freelancer Profile', icon: UserCircle2 },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function WorkspaceShell({
  activeSection,
  onSelectSection,
  onBackHome,
  onLogout,
  userName,
  userEmail,
  unreadMailCount = 0,
  openRequestsBadgeCount = 0,
  pageTitle,
  headerAction,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onBackHome}
          className="flex items-center gap-2.5 text-base font-bold text-white cursor-pointer whitespace-nowrap"
        >
          <BrandMark size={24} />
          <span>ClarityFlow</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#AAB9CC] hover:text-white cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Workspace navigation">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.groupLabel} className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-mono-data uppercase tracking-[0.14em] text-[#AAB9CC]/70">
              {group.groupLabel}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`relative w-full min-h-[42px] flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#42DDF2]/18 text-[#42DDF2] border border-[#42DDF2]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'text-[#AAB9CC] hover:text-white hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#42DDF2]"
                    />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'mail' && unreadMailCount > 0 && (
                    <span className="font-mono-data text-[11px] font-bold text-[#42DDF2] tabular-nums">
                      {unreadMailCount}
                    </span>
                  )}
                  {item.id === 'client-requests' && openRequestsBadgeCount > 0 && (
                    <span className="font-mono-data text-[11px] font-bold text-[#A18BFF] tabular-nums">
                      {openRequestsBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        <button
          type="button"
          onClick={() => {
            onSelectSection('profile');
            setMobileMenuOpen(false);
          }}
          className="w-full text-left px-2 py-1.5 rounded-xl hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <div className="text-[10px] font-mono-data text-[#42DDF2]">FREELANCER STUDIO</div>
          <div className="text-sm font-semibold text-white truncate">{userName}</div>
          <div className="text-xs text-[#AAB9CC] truncate">{userEmail}</div>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="cf-glass-btn flex-1 min-h-[38px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium text-[#AAB9CC] hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="cf-glass-btn flex-1 min-h-[38px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium text-[#AAB9CC] hover:text-rose-300 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#071321] text-white flex relative overflow-x-clip">
      {/* Subtle Glass Ambient Drifts Behind Workspace */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="cf-ambient-drift absolute -top-28 right-1/5 w-[30rem] h-[30rem] rounded-full blur-3xl opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(66,221,242,0.16) 0%, rgba(66,221,242,0) 70%)',
          }}
        />
        <div
          className="cf-ambient-drift absolute bottom-0 left-1/4 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(161,139,255,0.16) 0%, rgba(161,139,255,0) 70%)',
          }}
        />
      </div>

      {/* Desktop Frosted Glass Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#101E30]/78 backdrop-blur-xl border-r border-white/10 sticky top-0 h-screen z-20">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation menu"
            className="relative w-72 max-w-[85vw] bg-[#101E30]/92 backdrop-blur-xl border-r border-white/15 h-full z-10"
          >
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <header className="sticky top-0 z-20 h-16 cf-glass-header px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 inline-flex items-center justify-center rounded-lg text-[#AAB9CC] hover:text-white hover:bg-white/[0.06] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <motion.h1
              key={pageTitle}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="text-base sm:text-lg font-semibold text-white truncate"
            >
              {pageTitle}
            </motion.h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">{headerAction}</div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
