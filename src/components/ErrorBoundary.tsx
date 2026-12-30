import React from 'react';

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
      message: error.message || 'Something went wrong while loading this view.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Petal ErrorBoundary:', error.message);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something unexpected happened. Please reload to continue.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error && parsed.error.includes('permission')) {
          friendly = 'You do not have permission to perform this action.';
        }
      } catch {
        // Not structured JSON; keep friendly fallback
      }

      return (
        <div className="min-h-screen bg-[#FDF6F7] flex items-center justify-center p-6">
          <div className="petal-card max-w-sm w-full p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-medium text-[#2C1F24]">
              Let&apos;s try again
            </h1>
            <p className="text-sm text-[#6E5660] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-2xl bg-[#C9456E] text-white font-semibold text-sm hover:bg-[#B53A60] active:scale-[0.98] transition"
            >
              Reload Petal
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
