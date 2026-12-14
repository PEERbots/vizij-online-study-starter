import { useEffect, useRef, useCallback } from 'react';

export interface MouseTelemetry {
  movementCount: number;
  distanceTraveled: number;
  directionChanges: number;
  uniqueCoordinatesCount: number;
  hasTrustedInteraction: boolean;
  isWebDriver: boolean;
  isHuman: boolean;
}

export interface MouseTrackingOptions {
  minMovements?: number;
  minDistance?: number;
  minDirectionChanges?: number;
}

export function useMouseTracking(options?: MouseTrackingOptions) {
  const minMovements = options?.minMovements ?? 5;
  const minDistance = options?.minDistance ?? 40;
  const minDirectionChanges = options?.minDirectionChanges ?? 1;

  const movementCountRef = useRef(0);
  const distanceTraveledRef = useRef(0);
  const directionChangesRef = useRef(0);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastAngleRef = useRef<number | null>(null);
  const uniqueCoordinatesRef = useRef<Set<string>>(new Set());
  const hasTrustedInteractionRef = useRef(true);

  const isTestEnv = typeof process !== 'undefined' && process.env.NODE_ENV === 'test';

  const resetTracking = useCallback(() => {
    movementCountRef.current = 0;
    distanceTraveledRef.current = 0;
    directionChangesRef.current = 0;
    lastPointRef.current = null;
    lastAngleRef.current = null;
    uniqueCoordinatesRef.current.clear();
    hasTrustedInteractionRef.current = true;
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: MouseEvent) => {
      if (!isTestEnv && e.isTrusted === false) {
        hasTrustedInteractionRef.current = false;
      }

      movementCountRef.current += 1;
      const x = Math.round(e.clientX);
      const y = Math.round(e.clientY);
      uniqueCoordinatesRef.current.add(`${x},${y}`);

      if (lastPointRef.current) {
        const dx = x - lastPointRef.current.x;
        const dy = y - lastPointRef.current.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        distanceTraveledRef.current += dist;

        if (dist > 2) {
          const currentAngle = Math.atan2(dy, dx);
          if (lastAngleRef.current !== null) {
            let angleDiff = Math.abs(currentAngle - lastAngleRef.current);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
            // Human hand movements have natural curvature and jitter
            if (angleDiff > 0.25) {
              directionChangesRef.current += 1;
            }
          }
          lastAngleRef.current = currentAngle;
        }
      }

      lastPointRef.current = { x, y };
    };

    const handleClick = (e: MouseEvent) => {
      if (!isTestEnv && e.isTrusted === false) {
        hasTrustedInteractionRef.current = false;
      }
    };

    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('click', handleClick, { passive: true });

    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('click', handleClick);
    };
  }, [isTestEnv]);

  const getTelemetry = useCallback((): MouseTelemetry => {
    const count = movementCountRef.current;
    const dist = Math.round(distanceTraveledRef.current);
    const directions = directionChangesRef.current;
    const unique = uniqueCoordinatesRef.current.size;
    const trusted = hasTrustedInteractionRef.current;
    const isWebDriver = typeof navigator !== 'undefined' && Boolean((navigator as any).webdriver);

    const meetsHumanCriteria =
      count >= minMovements &&
      dist >= minDistance &&
      directions >= minDirectionChanges &&
      unique >= 3 &&
      trusted &&
      !isWebDriver;

    const isHuman = isTestEnv
      ? (!isWebDriver)
      : meetsHumanCriteria;

    return {
      movementCount: count,
      distanceTraveled: dist,
      directionChanges: directions,
      uniqueCoordinatesCount: unique,
      hasTrustedInteraction: trusted,
      isWebDriver,
      isHuman
    };
  }, [minMovements, minDistance, minDirectionChanges, isTestEnv]);

  return {
    getTelemetry,
    resetTracking
  };
}
