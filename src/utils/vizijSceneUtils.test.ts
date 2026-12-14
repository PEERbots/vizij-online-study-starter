// src/utils/vizijSceneUtils.test.ts
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  DEFAULT_ROOT_BOUNDS,
  computeAutoRootBoundsFromWorld,
  fromVizijBounds,
  resolveRuntimeRootId,
  sampleAnimationTrack,
  toVizijBounds,
} from './vizijSceneUtils';

describe('vizijSceneUtils', () => {
  describe('toVizijBounds & fromVizijBounds', () => {
    it('converts 3D RootBounds to 2D @vizij/runtime Bounds', () => {
      expect(toVizijBounds(DEFAULT_ROOT_BOUNDS)).toEqual({
        center: { x: 1.22, y: -0.2 },
        size: { x: 4.2, y: 2.8 },
      });
      expect(toVizijBounds(undefined)).toBeUndefined();
    });

    it('converts 2D @vizij/runtime Bounds to 3D RootBounds', () => {
      expect(
        fromVizijBounds({
          center: { x: 0.123, y: -0.456 },
          size: { x: 3.1415, y: 2.7182 },
        })
      ).toEqual({
        center: { x: 0.12, y: -0.46, z: 0 },
        size: { x: 3.14, y: 2.72, z: DEFAULT_ROOT_BOUNDS.size.z },
      });
      expect(fromVizijBounds(null)).toBeNull();
    });
  });

  describe('sampleAnimationTrack', () => {
    it('linearly interpolates keyframes and clamps outside the track range', () => {
      const points = [
        { stamp: 0, value: 0 },
        { stamp: 2, value: 1 },
        { stamp: 4, value: 0 },
      ];
      expect(sampleAnimationTrack(points, -1)).toBe(0);
      expect(sampleAnimationTrack(points, 1)).toBeCloseTo(0.5);
      expect(sampleAnimationTrack(points, 2)).toBe(1);
      expect(sampleAnimationTrack(points, 3)).toBeCloseTo(0.5);
      expect(sampleAnimationTrack(points, 10)).toBe(0);
      expect(sampleAnimationTrack([], 1)).toBe(0);
    });
  });

  describe('computeAutoRootBoundsFromWorld', () => {
    it('returns null for empty world', () => {
      expect(computeAutoRootBoundsFromWorld({})).toBeNull();
    });

    it('computes bounds ignoring background geometry and lights', () => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.MeshBasicMaterial()
      );
      mesh.position.set(0, 1, 0);
      mesh.updateMatrixWorld(true);

      const world = {
        bg_geo_plane: {
          name: 'bg_geo',
          refs: { root: { current: new THREE.Mesh(new THREE.PlaneGeometry(10, 10)) } },
        },
        dir_light: {
          name: 'directional_light',
          refs: { root: { current: new THREE.DirectionalLight() } },
        },
        face_mesh: {
          name: 'face',
          refs: { mesh: { current: mesh } },
        },
      };

      const bounds = computeAutoRootBoundsFromWorld(world);
      expect(bounds).not.toBeNull();
      expect(bounds?.center.y).toBeCloseTo(1, 1);
      expect(bounds?.size.x).toBeGreaterThan(2); // with margin
    });
  });

  describe('resolveRuntimeRootId', () => {
    it('returns runtimeRootId when present in world', () => {
      const world = { 'my-root': { name: 'root' } };
      expect(resolveRuntimeRootId('my-root', world)).toBe('my-root');
    });

    it('finds exact namespace root if runtimeRootId is not in world', () => {
      const world = {
        'vizij-robot/root': { name: 'root' },
        'other/node': { name: 'node' },
      };
      expect(resolveRuntimeRootId(undefined, world, 'vizij-robot')).toBe('vizij-robot/root');
    });

    it('falls back to any root/scene/rig entry if namespace does not match', () => {
      const world = {
        'avatar/rig': { name: 'rig' },
      };
      expect(resolveRuntimeRootId(undefined, world)).toBe('avatar/rig');
    });
  });

  describe('DEFAULT_ROOT_BOUNDS', () => {
    it('has standard fallback dimensions', () => {
      expect(DEFAULT_ROOT_BOUNDS.center).toEqual({ x: 1.22, y: -0.2, z: 0.03 });
      expect(DEFAULT_ROOT_BOUNDS.size.x).toBe(4.2);
    });
  });
});
