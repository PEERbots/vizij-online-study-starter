import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ROBOT_FACES } from '../config/experimentConfig';
import { ALL_ANIMATIONS } from '../config/animations';
import {
  DEFAULT_ROBOT_BODY_ID,
  ROBOT_BODIES,
  getRobotBodyConfig,
} from '../config/robotBodies';

function expectValidGlbBinary(absolutePath: string) {
  expect(fs.existsSync(absolutePath)).toBe(true);
  const buffer = fs.readFileSync(absolutePath);
  expect(buffer.length).toBeGreaterThan(100000);
  // Check GLB 4-byte ASCII magic header "glTF"
  expect(buffer.toString('ascii', 0, 4)).toBe('glTF');
  // Check version (must be 2)
  expect(buffer.readUInt32LE(4)).toBe(2);
  // Check declared length matches file size
  expect(buffer.readUInt32LE(8)).toBe(buffer.length);
}

describe('ViziJ Robot Face & Asset Integrity Tests', () => {
  it('verifies that all configured GLB face models exist on disk and are valid GLB v2 binaries', () => {
    expect(ROBOT_FACES.length).toBeGreaterThan(0);

    ROBOT_FACES.forEach((face) => {
      expect(face.glbUrl).toBeTruthy();
      const relativePath = face.glbUrl.startsWith('/') ? face.glbUrl.slice(1) : face.glbUrl;
      const absolutePath = path.resolve(process.cwd(), 'public', relativePath);
      expectValidGlbBinary(absolutePath);
    });
  });

  it('verifies all configured stimulus conditions have unique IDs and valid rig delta adjustments', () => {
    expect(ROBOT_FACES.length).toBeGreaterThan(0);

    const stimulusIds = ROBOT_FACES.map((f) => f.stimulusId);
    expect(new Set(stimulusIds).size).toBe(ROBOT_FACES.length);

    ROBOT_FACES.forEach((face) => {
      expect(typeof face.stimulusId).toBe('string');
      expect(face.stimulusId.length).toBeGreaterThan(0);
      expect(face.glbUrl).toBeTruthy();
      expect(typeof face.adjustments).toBe('object');

      Object.entries(face.adjustments).forEach(([rigPath, val]) => {
        expect(rigPath).toMatch(/^rig\//);
        expect(typeof val).toBe('number');
        expect(Number.isFinite(val)).toBe(true);
      });
    });
  });

  it('verifies starter GLB files (face_baseline.glb and face_animation.glb) are valid GLB v2 binaries', () => {
    expectValidGlbBinary(path.resolve(process.cwd(), 'public/faces/face_baseline.glb'));
    expectValidGlbBinary(path.resolve(process.cwd(), 'public/faces/face_animation.glb'));
  });

  it('verifies external animation JSON files referenced in ALL_ANIMATIONS exist and parse cleanly', () => {
    expect(ALL_ANIMATIONS.length).toBeGreaterThan(0);

    ALL_ANIMATIONS.forEach((anim) => {
      expect(anim.id).toBeTruthy();
      expect(anim.clip.name).toBeTruthy();

      if (anim.clipUrl) {
        const relativePath = anim.clipUrl.startsWith('/') ? anim.clipUrl.slice(1) : anim.clipUrl;
        const absolutePath = path.resolve(process.cwd(), 'public', relativePath);
        expect(fs.existsSync(absolutePath)).toBe(true);

        const parsed = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
        expect(parsed.id).toBe(anim.id);
        expect(Array.isArray(parsed.clip?.tracks)).toBe(true);
        expect(parsed.clip.tracks.length).toBeGreaterThan(0);
      } else {
        expect(anim.clip.tracks.length).toBeGreaterThan(0);
      }
    });
  });

  it('verifies declarative ROBOT_BODIES map preserves built-in keys and valid public images', () => {
    const requiredKeys = ['paper_robot', 'paper_robot_white', 'rectangular', 'circular', 'none'];
    requiredKeys.forEach((key) => {
      expect(ROBOT_BODIES[key]).toBeDefined();
    });

    Object.values(ROBOT_BODIES).forEach((body) => {
      expect(body.bezelClass).toBeTruthy();
      if (body.imageUrl) {
        const relativePath = body.imageUrl.startsWith('/') ? body.imageUrl.slice(1) : body.imageUrl;
        const absolutePath = path.resolve(process.cwd(), 'public', relativePath);
        expect(fs.existsSync(absolutePath)).toBe(true);
      }
    });

    expect(getRobotBodyConfig('unknown_key').id).toBe(DEFAULT_ROBOT_BODY_ID);
    expect(getRobotBodyConfig('none').imageUrl).toBeNull();
  });
});
