// src/utils/vizijSceneUtils.ts
import * as THREE from 'three';
import type { Bounds } from '@vizij/runtime';
import type { AnimationKeyframePoint } from '../config/animations';

export interface RootBounds {
  center: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
}

export const DEFAULT_ROOT_BOUNDS: RootBounds = {
  center: { x: 1.22, y: -0.2, z: 0.03 },
  size: { x: 4.2, y: 2.8, z: 2.0 },
};

/**
 * Converts a 3D `RootBounds` object into the 2D `Bounds` shape expected by
 * `@vizij/render`'s `<Vizij bounds={...} />` prop.
 */
export function toVizijBounds(rootBounds?: RootBounds | null): Bounds | undefined {
  if (!rootBounds) return undefined;
  return {
    center: { x: rootBounds.center.x, y: rootBounds.center.y },
    size: { x: rootBounds.size.x, y: rootBounds.size.y },
  };
}

/**
 * Converts `@vizij/runtime`'s 2D `description.rootBounds` into a `RootBounds` object.
 */
export function fromVizijBounds(bounds?: Bounds | null): RootBounds | null {
  if (!bounds) return null;
  return {
    center: {
      x: parseFloat(bounds.center.x.toFixed(2)),
      y: parseFloat(bounds.center.y.toFixed(2)),
      z: 0,
    },
    size: {
      x: parseFloat(bounds.size.x.toFixed(2)),
      y: parseFloat(bounds.size.y.toFixed(2)),
      z: DEFAULT_ROOT_BOUNDS.size.z,
    },
  };
}

/**
 * Linearly samples an animation track's sorted keyframe points at time `t` (seconds).
 */
export function sampleAnimationTrack(points: AnimationKeyframePoint[], t: number): number {
  if (points.length === 0) return 0;
  if (t <= points[0].stamp) return points[0].value;
  const last = points[points.length - 1];
  if (t >= last.stamp) return last.value;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (t >= a.stamp && t <= b.stamp) {
      const span = b.stamp - a.stamp;
      const frac = span > 0 ? (t - a.stamp) / span : 0;
      return a.value + (b.value - a.value) * frac;
    }
  }
  return last.value;
}

/**
 * Calculates axis-aligned root bounds around the face elements in a Three.js world map,
 * ignoring background geometry planes or light/camera helpers.
 */
export function computeAutoRootBoundsFromWorld(world: Record<string, any>): RootBounds | null {
  if (!world || Object.keys(world).length === 0) return null;

  const box = new THREE.Box3();
  let count = 0;

  Object.entries(world).forEach(([id, element]: [string, any]) => {
    const lowerId = id.toLowerCase();
    const lowerName = (element?.name || '').toLowerCase();

    // Exclude background planes, camera/light helpers, grid
    if (
      lowerId.includes('bg_geo') ||
      lowerName.includes('bg_geo') ||
      lowerId.includes('background') ||
      lowerName.includes('background') ||
      lowerId.includes('light') ||
      lowerId.includes('camera')
    ) {
      return;
    }

    if (element?.refs) {
      Object.values(element.refs).forEach((ref: any) => {
        if (ref?.current && ref.current.isObject3D) {
          try {
            ref.current.updateWorldMatrix?.(true, true);
            box.expandByObject(ref.current);
            count++;
          } catch {
            // Ignore detached node matrices
          }
        }
      });
    }
  });

  if (count === 0 || box.isEmpty()) return null;

  const centerVec = new THREE.Vector3();
  const sizeVec = new THREE.Vector3();
  box.getCenter(centerVec);
  box.getSize(sizeVec);

  const rawSizeX = Math.max(0.5, sizeVec.x);
  const rawSizeY = Math.max(0.5, sizeVec.y);
  const rawSizeZ = sizeVec.z < 0.01 ? 2.0 : Math.max(0.5, sizeVec.z);

  // Apply a 15% margin so face elements fit comfortably within the camera frame
  const margin = 1.15;

  return {
    center: {
      x: parseFloat(centerVec.x.toFixed(2)),
      y: parseFloat(centerVec.y.toFixed(2)),
      z: parseFloat(centerVec.z.toFixed(2)),
    },
    size: {
      x: parseFloat((rawSizeX * margin).toFixed(2)),
      y: parseFloat((rawSizeY * margin).toFixed(2)),
      z: parseFloat((rawSizeZ * margin).toFixed(2)),
    },
  };
}

/**
 * Resolves the root 3D object ID within a world map, with fallbacks for
 * namespace conventions and scene root hierarchies.
 */
export function resolveRuntimeRootId(
  runtimeRootId: string | null | undefined,
  world: Record<string, any>,
  namespace?: string
): string | undefined {
  if (!world || Object.keys(world).length === 0) return undefined;

  if (runtimeRootId && world[runtimeRootId]) return runtimeRootId;

  const fallbackRootCandidate = Object.keys(world).find((id) => {
    const entry = world[id];
    const candidateId = String(id ?? '');
    const candidateName = String(entry?.name ?? '').toLowerCase();
    return candidateId.endsWith('/root') || candidateId === 'root' || candidateName === 'scene' || candidateName === 'rig';
  });

  if (!namespace) return fallbackRootCandidate;

  const namespacedCandidates = Object.keys(world).filter((id) => {
    const candidateId = String(id ?? '');
    const entry = world[id];
    if (!entry) return false;

    const candidateName = String(entry.name ?? '');
    return (
      candidateId === namespace ||
      candidateId === `${namespace}/root` ||
      candidateId.startsWith(`${namespace}/`) ||
      candidateId.endsWith(`/${namespace}`) ||
      candidateName === namespace ||
      candidateName.startsWith(`${namespace}/`) ||
      candidateId.endsWith(`/${namespace}/root`)
    );
  });

  const exactNamespaceRoot = namespacedCandidates.find((id) => id === `${namespace}/root` || id === `${namespace}/Scene` || id === `${namespace}/scene`);
  if (exactNamespaceRoot) return exactNamespaceRoot;

  const sceneGroup = namespacedCandidates.find((id) => {
    const entry = world[id];
    const lowerName = String(entry?.name ?? '').toLowerCase();
    const lowerId = String(id ?? '').toLowerCase();
    return lowerName === 'scene' || lowerName === 'rig' || lowerId === 'scene' || lowerId === 'rig' || lowerId.endsWith('/root');
  });

  if (sceneGroup) return sceneGroup;

  return namespacedCandidates[namespacedCandidates.length - 1] ?? fallbackRootCandidate;
}
