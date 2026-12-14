// src/utils/wasmErrorGuard.ts

/**
 * Installs window-level error handlers to catch orphan WebAssembly traps
 * (e.g., 'RuntimeError: unreachable' from disposed @vizij/runtime loops)
 * preventing them from causing unhandled page crashes.
 */
export function installWasmErrorGuard(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleWindowError = (event: ErrorEvent) => {
    const message = String(event?.message || event?.error?.message || '');
    const isWasmUnreachable =
      message.includes('unreachable') ||
      event?.error?.name === 'RuntimeError' ||
      (event?.error instanceof Error && event.error.name === 'RuntimeError');

    if (isWasmUnreachable) {
      console.warn('[WasmErrorGuard] Intercepted background WebAssembly trap:', message);
      // Prevent default unhandled error handling if it's from a background Wasm loop
      event.preventDefault?.();
      return true;
    }
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event?.reason;
    const message = String(reason?.message || reason || '');
    const isWasmUnreachable =
      message.includes('unreachable') ||
      reason?.name === 'RuntimeError';

    if (isWasmUnreachable) {
      console.warn('[WasmErrorGuard] Intercepted background WebAssembly rejection:', message);
      event.preventDefault?.();
    }
  };

  window.addEventListener('error', handleWindowError);
  window.addEventListener('unhandledrejection', handleUnhandledRejection);

  return () => {
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
  };
}
