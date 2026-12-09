import React, { useState } from 'react';
import {
  FileCheck2,
  FileText,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';

export type WorkspaceSection =
  | 'overview'
  | 'projects'
  | 'clients'
  | 'new-analysis'
  | 'briefs'
  | 'scope-guard'
  | 'proposals'
  | 'settings';

interface WorkspaceShellProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onBackHome: () => void;
  onLogout: () => Promise<void>;
  userName: string;
  userEmail: string;
  pageTitle: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

const SIDEBAR_ITEMS: {
  id: WorkspaceSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'new-analysis', label: 'New Analysis', icon: PlusCircle },
  { id: 'briefs', label: 'Project Briefs', icon: FileCheck2 },
  { id: 'scope-guard', label: 'AI Scope Guard', icon: ShieldAlert },
  { id: 'proposals', label: 'Proposals', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function WorkspaceShell({
  activeSection,
  onSelectSection,
  onBackHome,
  onLogout,
  userName,
  userEmail,
  pageTitle,
  headerAction,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-400/15">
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
          className="lg:hidden p-2 rounded-lg text-[#AAB9CC] hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#42DDF2]/14 text-[#42DDF2] border border-[#42DDF2]/30'
                  : 'text-[#AAB9CC] hover:text-white hover:bg-[#192C42]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-400/15 space-y-3">
        <div className="px-2">
          <div className="text-sm font-semibold text-white truncate">{userName}</div>
          <div className="text-xs text-[#AAB9CC] truncate">{userEmail}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium bg-[#192C42] text-[#AAB9CC] hover:text-white border border-slate-400/15 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium bg-[#192C42] text-[#AAB9CC] hover:text-rose-300 border border-slate-400/15 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#071321] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#101E30] border-r border-slate-400/15 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#101E30] border-r border-slate-400/20 h-full z-10">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-[#101E30]/95 backdrop-blur-md border-b border-slate-400/15 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#AAB9CC] hover:text-white hover:bg-[#192C42]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-white truncate">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">{headerAction}</div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
