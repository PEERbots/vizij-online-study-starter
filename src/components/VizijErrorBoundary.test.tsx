// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { VizijErrorBoundary } from './VizijErrorBoundary';

// Helper component that throws on demand
function FaultyComponent({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    const err = new Error('unreachable');
    err.name = 'RuntimeError';
    throw err;
  }
  return <div>3D Scene Loaded Successfully</div>;
}

describe('VizijErrorBoundary', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Silence React's console.error log for expected test errors
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
  });

  it('renders children when no error occurs', () => {
    render(
      <VizijErrorBoundary>
        <FaultyComponent shouldThrow={false} />
      </VizijErrorBoundary>
    );

    expect(screen.getByText('3D Scene Loaded Successfully')).toBeInTheDocument();
  });

  it('catches rendering/Wasm crashes and renders the crash recovery alert with refresh button', () => {
    render(
      <VizijErrorBoundary resetKey="trial-1">
        <FaultyComponent shouldThrow={true} />
      </VizijErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByText(/The rendering engine crashed, please refresh/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refresh Page/i })).toBeInTheDocument();
  });

  it('automatically resets error boundary when resetKey changes (e.g. next trial)', () => {
    const { rerender } = render(
      <VizijErrorBoundary resetKey="trial-1">
        <FaultyComponent shouldThrow={true} />
      </VizijErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    // Advancing to next trial updates resetKey and renders a working component
    rerender(
      <VizijErrorBoundary resetKey="trial-2">
        <FaultyComponent shouldThrow={false} />
      </VizijErrorBoundary>
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('3D Scene Loaded Successfully')).toBeInTheDocument();
  });

  it('triggers window.location.reload when the user clicks Refresh Page', () => {
    // Mock window.location.reload
    const reloadMock = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { reload: reloadMock },
      writable: true,
    });

    render(
      <VizijErrorBoundary resetKey="trial-1">
        <FaultyComponent shouldThrow={true} />
      </VizijErrorBoundary>
    );

    const refreshButton = screen.getByRole('button', { name: /Refresh Page/i });
    fireEvent.click(refreshButton);

    expect(reloadMock).toHaveBeenCalledTimes(1);
  });
});
