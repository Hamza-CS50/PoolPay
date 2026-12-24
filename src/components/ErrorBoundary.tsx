import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('PoolPay UI ErrorBoundary:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'record'})`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E0D5] rounded-xl p-8">
            <div className="flex items-center gap-3 text-[#B91C1C] mb-4">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold text-[#1C1917]">Something went wrong</h1>
            </div>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6 break-words">
              {friendly}
            </p>
            <button
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#047857] text-white rounded-lg hover:bg-[#065F46] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reload PoolPay
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
