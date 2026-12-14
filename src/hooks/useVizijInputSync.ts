import { useEffect, useRef } from 'react';
import { useVizijRuntime } from '@vizij/runtime-react';

export interface VizijRuntimeLike {
  ready?: boolean;
  running?: boolean;
  selfPaced?: boolean;
  writeValues?: (values: Record<string, number | { float: number }>) => void;
  setValue?: (path: string, value: number | { float: number }) => void;
  setInput?: (path: string, value: { float: number }) => void;
  holdKeys?: (keys: string[]) => void;
  releaseKeys?: (keys?: string[]) => void;
  step?: (dtMs: number) => void;
}

export interface UseVizijInputSyncOptions {
  /**
   * Keys that should NOT be held against animations/behaviors (e.g. channels
   * driven by an animation clamp or offset).
   */
  excludeHoldKeys?: string[];
}

/**
 * Writes static rig adjustments to a `@vizij/runtime` 9.x `Runtime` instance
 * via batched `writeValues()` (falling back to `setValue()` or legacy `setInput()`).
 *
 * When the runtime is not self-paced (not under `run()`), steps it once with
 * `step(0)` so the new values propagate immediately without advancing clocks.
 */
export function applyVizijInputs(
  runtime: VizijRuntimeLike | null | undefined,
  adjustments: Record<string, number> = {}
) {
  if (!runtime) return;
  if ('ready' in runtime && runtime.ready === false) return;

  const entries = Object.entries(adjustments);
  const hasCustomAdjustments = entries.length > 0;

  if (hasCustomAdjustments) {
    if (typeof runtime.writeValues === 'function') {
      try {
        runtime.writeValues(adjustments);
      } catch {
        // Ignore unmapped input paths or disposed runtime handles
      }
    } else if (typeof runtime.setValue === 'function') {
      for (const [inputPath, value] of entries) {
        try {
          runtime.setValue(inputPath, value);
        } catch {
          // Ignore unmapped input paths or disposed runtime handles
        }
      }
    } else if (typeof runtime.setInput === 'function') {
      for (const [inputPath, value] of entries) {
        try {
          runtime.setInput(inputPath, { float: value });
        } catch {
          // Ignore unmapped input paths or disposed runtime handles
        }
      }
    }
  }

  // If the engine is already running in self-paced mode (via run()),
  // do NOT call step(0): concurrent manual steps while run() is active violate
  // the Arora engine contract.
  const isSelfPaced = Boolean(runtime.running || runtime.selfPaced);
  if (!isSelfPaced && typeof runtime.step === 'function') {
    try {
      runtime.step(0);
      if (!hasCustomAdjustments && typeof runtime.writeValues !== 'function') {
        runtime.step(0);
      }
    } catch {
      // Safely ignore step errors on non-standard or disposed runtimes
    }
  }
}

/**
 * Syncs custom static face rig adjustments (like eye color or eyebrow position)
 * into the active `@vizij/runtime` 9.x device whenever they change or when the
 * face becomes ready.
 *
 * Uses `runtime.holdKeys()` so static overrides are not overwritten by a GLB's
 * active program or animation, and releases held keys on cleanup.
 */
export function useVizijInputSync(
  adjustments: Record<string, number> = {},
  options?: UseVizijInputSyncOptions
) {
  const { runtime, status } = useVizijRuntime();
  const heldKeysRef = useRef<string[]>([]);
  const excludeKeySignature = (options?.excludeHoldKeys ?? []).join('\n');

  useEffect(() => {
    if (!runtime || status !== 'ready') return;

    const excludeSet = new Set(excludeKeySignature ? excludeKeySignature.split('\n') : []);
    const keysToHold = Object.keys(adjustments).filter((key) => !excludeSet.has(key));

    applyVizijInputs(runtime, adjustments);

    if (keysToHold.length > 0 && typeof runtime.holdKeys === 'function') {
      try {
        runtime.holdKeys(keysToHold);
        heldKeysRef.current = keysToHold;
      } catch {
        // Ignore if runtime was disposed mid-effect
      }
    }

    return () => {
      if (heldKeysRef.current.length > 0 && typeof runtime.releaseKeys === 'function') {
        try {
          runtime.releaseKeys(heldKeysRef.current);
        } catch {
          // Runtime may already be disposed during unmount/reload
        }
        heldKeysRef.current = [];
      }
    };
  }, [adjustments, runtime, status, excludeKeySignature]);
}
