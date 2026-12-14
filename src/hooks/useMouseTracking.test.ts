// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { useMouseTracking } from './useMouseTracking';

afterEach(() => {
  cleanup();
});

describe('useMouseTracking', () => {
  it('tracks mouse movement distance and direction changes', () => {
    const { result } = renderHook(() => useMouseTracking({ minMovements: 3, minDistance: 10 }));

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: 10 }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 30, clientY: 20 }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 40 }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, clientY: 60 }));
    });

    const telemetry = result.current.getTelemetry();
    expect(telemetry.movementCount).toBe(4);
    expect(telemetry.distanceTraveled).toBeGreaterThan(30);
    expect(telemetry.uniqueCoordinatesCount).toBe(4);
    expect(telemetry.directionChanges).toBeGreaterThanOrEqual(1);
    expect(telemetry.isHuman).toBe(true);
  });

  it('resets telemetry on resetTracking call', () => {
    const { result } = renderHook(() => useMouseTracking());

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: 10 }));
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 20, clientY: 20 }));
    });

    expect(result.current.getTelemetry().movementCount).toBe(2);

    act(() => {
      result.current.resetTracking();
    });

    const resetTelemetry = result.current.getTelemetry();
    expect(resetTelemetry.movementCount).toBe(0);
    expect(resetTelemetry.distanceTraveled).toBe(0);
  });
});
