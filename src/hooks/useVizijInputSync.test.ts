import { describe, it, expect, vi } from 'vitest';

vi.mock('@vizij/runtime-react', () => ({
  useVizijRuntime: () => ({
    vizijId: 'default',
    status: 'ready',
    error: null,
    behaviorError: undefined,
    runtime: null,
    description: null,
  }),
}));

import { resolveRuntimeRootId } from '../utils/vizijSceneUtils';
import { applyVizijInputs } from './useVizijInputSync';

describe('useVizijInputSync', () => {
  it('writes batched adjustments via @vizij/runtime 9.x writeValues() and skips step when running', () => {
    const writeValues = vi.fn();
    const step = vi.fn();
    const runtime = {
      running: true,
      writeValues,
      step,
    };

    applyVizijInputs(runtime, {
      'rig/test/eye_x': 0.8,
      'rig/test/eye_y': -0.2,
    });

    expect(writeValues).toHaveBeenCalledWith({
      'rig/test/eye_x': 0.8,
      'rig/test/eye_y': -0.2,
    });
    expect(step).not.toHaveBeenCalled();
  });

  it('writes adjustments via writeValues() and steps once with dt=0 when not self-paced', () => {
    const writeValues = vi.fn();
    const step = vi.fn();
    const runtime = {
      running: false,
      writeValues,
      step,
    };

    applyVizijInputs(runtime, { 'rig/test/path': 0.5 });

    expect(writeValues).toHaveBeenCalledWith({ 'rig/test/path': 0.5 });
    expect(step).toHaveBeenCalledTimes(1);
    expect(step).toHaveBeenCalledWith(0);
  });

  it('falls back to legacy setInput() and double-step when adjustments are empty on legacy runtimes', () => {
    const step = vi.fn();
    const setInput = vi.fn();
    const runtime = {
      ready: true,
      running: false,
      setInput,
      step,
    };

    applyVizijInputs(runtime, {});

    expect(setInput).not.toHaveBeenCalled();
    expect(step).toHaveBeenCalledTimes(2);
  });

  it('safely handles Wasm traps in writeValues or step without throwing uncaught exceptions', () => {
    const runtime = {
      running: false,
      writeValues: vi.fn(() => {
        const err = new Error('unreachable');
        err.name = 'RuntimeError';
        throw err;
      }),
      step: vi.fn(() => {
        const err = new Error('unreachable');
        err.name = 'RuntimeError';
        throw err;
      }),
    };

    expect(() => {
      applyVizijInputs(runtime, { 'rig/test/path': 0.5 });
    }).not.toThrow();
  });

  it('matches the current runtime namespace instead of guessing from the shared global world', () => {
    const world = {
      'vizij-blue_eyes/root': { type: 'group', name: 'Scene' },
      'vizij-baseline/root': { type: 'group', name: 'Scene' },
    };

    expect(resolveRuntimeRootId(undefined, world, 'vizij-baseline')).toBe('vizij-baseline/root');
  });

  it('accepts namespaced root ids even when the world entry is not a typical group record', () => {
    const world = {
      'vizij-blue_eyes/root': { type: 'mesh', name: 'Scene' },
      'vizij-baseline/root': { type: 'object', name: 'root' },
    };

    expect(resolveRuntimeRootId(undefined, world, 'vizij-baseline')).toBe('vizij-baseline/root');
  });
});
