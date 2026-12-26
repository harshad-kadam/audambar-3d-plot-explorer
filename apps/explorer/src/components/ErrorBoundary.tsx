import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unable to initialize 3D view.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#FAF3E3] p-6 text-center">
          <div className="glass-cream max-w-md rounded-2xl p-6">
            <img
              src="/brand/audambar-emblem.png"
              alt="Audambar"
              className="mx-auto mb-3 h-16 w-16 rounded-xl object-contain"
            />
            <h2 className="font-brand text-xl font-bold text-[#2E1E12]">3D View Unavailable</h2>
            <p className="mt-2 text-sm text-[#6A4E37]">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 min-h-11 rounded-xl bg-[#C6822A] px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.98]"
            >
              Reload Explorer
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
