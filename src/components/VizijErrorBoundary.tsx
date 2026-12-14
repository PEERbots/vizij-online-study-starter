import { Component, type ReactNode, type ErrorInfo } from 'react';

export interface VizijErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string | number;
}

interface VizijErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  prevResetKey?: string | number;
}

export class VizijErrorBoundary extends Component<VizijErrorBoundaryProps, VizijErrorBoundaryState> {
  constructor(props: VizijErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, prevResetKey: props.resetKey };
  }

  static getDerivedStateFromError(error: Error): Partial<VizijErrorBoundaryState> {
    return { hasError: true, error };
  }

  static getDerivedStateFromProps(
    props: VizijErrorBoundaryProps,
    state: VizijErrorBoundaryState
  ): Partial<VizijErrorBoundaryState> | null {
    if (state.hasError && props.resetKey !== state.prevResetKey) {
      return { hasError: false, error: null, prevResetKey: props.resetKey };
    }
    if (props.resetKey !== state.prevResetKey) {
      return { prevResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn('[VizijErrorBoundary] Caught 3D canvas or WebAssembly engine crash:', error, errorInfo);
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 text-slate-100 p-6 text-center z-30 select-none animate-fade-in"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-2xl mb-3 shadow-lg">
            ⚠️
          </div>
          <h4 className="text-sm font-bold text-white mb-1">
            Rendering Engine Interrupted
          </h4>
          <p className="text-xs text-slate-300 max-w-[250px] leading-relaxed mb-4">
            The rendering engine crashed, please refresh. Your evaluation progress is automatically saved.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2"
          >
            <span>🔄</span> Refresh Page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
