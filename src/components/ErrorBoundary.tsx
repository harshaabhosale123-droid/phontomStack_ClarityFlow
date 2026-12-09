import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { formatFriendlyFirestoreError } from '../lib/firestoreError';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFriendlyFirestoreError(error),
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#071321] text-white flex items-center justify-center p-6">
          <div className="cf-card max-w-md w-full rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-300">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">Something went wrong</h2>
            </div>
            <p className="text-sm text-[#AAB9CC] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cf-cyan-btn inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Reload ClarityFlow
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
