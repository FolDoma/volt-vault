import React from 'react';
import { RotateCcw } from 'lucide-react';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode | ((error: Error | null, reset: () => void) => React.ReactNode);
  onError?: (error: Error, info: React.ErrorInfo) => void;
  resetKey?: string | number | boolean | null;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    if (this.props.onError) {
      this.props.onError(error, info);
    }
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, info.componentStack);
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { fallback } = this.props;
    if (fallback !== undefined) {
      return typeof fallback === 'function'
        ? fallback(this.state.error, this.handleReset)
        : fallback;
    }

    return (
      <div
        className="flex min-h-[100dvh] w-full items-center justify-center px-6 py-10"
        style={{
          background: 'var(--bg, #050608)',
          color: 'var(--text, #ffffff)'
        }}
      >
        <div
          className="glass-panel flex w-full max-w-sm flex-col items-center rounded-3xl p-6 text-center"
          style={{
            border: '1px solid var(--border, rgba(255,255,255,0.12))',
            background: 'var(--glass-strong, rgba(20,22,27,0.88))'
          }}
        >
          <div
            className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{
              background: 'var(--track, rgba(255,255,255,0.12))',
              color: 'var(--accent, #95d600)'
            }}
          >
            <RotateCcw className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight">VoltVault hit a snag</h1>
          <p
            className="mt-2 text-sm leading-relaxed"
            style={{ color: 'var(--text-muted, rgba(255,255,255,0.74))' }}
          >
            Your scans and collection are safely stored on this device. Reload to recover.
          </p>
          {import.meta.env.DEV && this.state.error?.message && (
            <p
              className="mt-3 w-full truncate rounded-xl px-3 py-2 font-mono text-[11px]"
              style={{
                background: 'var(--surface-solid, #111317)',
                color: 'var(--danger, #ff453a)'
              }}
            >
              {this.state.error.message}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="pressable mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold"
            style={{
              background: 'var(--cta-bg, #ffffff)',
              color: 'var(--cta-fg, #050608)'
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Reload Vault
          </button>
        </div>
      </div>
    );
  }
}

export interface WebGLErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  resetKey?: string | number | boolean | null;
  onError?: (error: Error, info: React.ErrorInfo) => void;
}

export function WebGLErrorBoundary({
  children,
  fallback = null,
  resetKey,
  onError
}: WebGLErrorBoundaryProps) {
  return (
    <ErrorBoundary fallback={fallback} resetKey={resetKey} onError={onError}>
      {children}
    </ErrorBoundary>
  );
}
