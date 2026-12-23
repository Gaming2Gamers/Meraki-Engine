import React from 'react';

interface StudioErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  StudioErrorBoundaryState
> {
  public state: StudioErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: unknown): StudioErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error ?? 'Unknown runtime error');
    return { hasError: true, errorMessage: msg };
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      window.localStorage.clear();
    } catch {
      // Ignore storage access errors in restricted iframes
    }
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0f13] p-6 text-[#eceef2]">
        <div className="w-full max-w-md rounded-xl border border-[#2d3340] bg-[#151821] p-6 shadow-2xl">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#e59a38]">
            Meraki Genesis Forge ∞ · Recovery Gate
          </div>
          <h1 className="mt-1.5 text-base font-semibold text-white">
            Studio Viewport Interrupted
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#9ca3b5]">
            A browser or graphics initialization error interrupted startup. You can reload the studio or reset cached state cleanly.
          </p>
          {this.state.errorMessage && (
            <pre className="mt-3 max-h-28 overflow-auto rounded-lg border border-[#252a36] bg-[#0d0f14] p-2.5 font-mono text-[11px] text-[#e59a38]">
              {this.state.errorMessage}
            </pre>
          )}
          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-lg bg-[#e59a38] px-3.5 py-2 text-xs font-semibold text-[#111318] hover:bg-[#f0a94a] transition-colors cursor-pointer"
            >
              Reload Studio
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="rounded-lg border border-[#2f3646] bg-[#1c202b] px-3.5 py-2 text-xs font-medium text-[#d4dae6] hover:border-[#e59a38] transition-colors cursor-pointer"
            >
              Reset Cache &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
