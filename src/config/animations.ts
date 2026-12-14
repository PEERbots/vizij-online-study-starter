/**
 * Declarative animation definitions and loader for Vizij face stimuli.
 *
 * Small starter clips are defined inline below; large motion-capture or
 * performance clips live as external JSON files under `public/animations/`
 * and are fetched on demand via `loadAnimationAsset()`.
 *
 * To add your own animation:
 * 1. Drop a JSON file in `public/animations/<my_anim>.json` with `{ id, clip, setup }`.
 * 2. Register an entry in `ALL_ANIMATIONS` with `clipUrl: '/animations/<my_anim>.json'`.
 * 3. Reference its `id` via `defaultAnimationId` in `src/config/conditionConfig.ts`.
 */

export interface AnimationKeyframePoint {
  id?: string;
  stamp: number;
  value: number;
}

export interface AnimationClipTrack {
  id: string;
  name?: string;
  animatableId?: string;
  channel: string;
  points: AnimationKeyframePoint[];
}

export interface AnimationClipData {
  id: string;
  name: string;
  duration: number;
  groups: unknown[];
  tracks: AnimationClipTrack[];
}

export interface AnimationPlayerSetup {
  loop_mode?: 'loop' | 'once' | 'ping_pong' | 'bounce';
  speed?: number;
}

export interface AnimationAsset {
  id: string;
  /** Optional public URL (e.g. '/animations/face1.json') for externally stored clip data */
  clipUrl?: string;
  clip: AnimationClipData;
  setup?: {
    player?: AnimationPlayerSetup;
  };
}

export const blinkAnimation: AnimationAsset = {
  id: 'blink',
  clip: {
    id: 'blink',
    name: 'Blink',
    duration: 4.0,
    groups: [],
    tracks: [
      {
        id: 'track_l_curvedn',
        name: 'Left Lid Curve Down',
        animatableId: 'rig/study-rig-eye-test/propsrig/l_tlid/curvedn/value',
        channel: 'rig/study-rig-eye-test/propsrig/l_tlid/curvedn/value',
        points: [
          { id: 'pt_l_c_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_l_c_1', stamp: 2.0, value: 0.0 },
          { id: 'pt_l_c_2', stamp: 2.15, value: 0.85 }, // Closed
          { id: 'pt_l_c_3', stamp: 2.3, value: 0.0 }, // Open
          { id: 'pt_l_c_4', stamp: 4.0, value: 0.0 },
        ],
      },
      {
        id: 'track_l_lid_updn',
        name: 'Left Lid Up Down',
        animatableId: 'rig/study-rig-eye-test/propsrig/l_tlid/lid_updn/value',
        channel: 'rig/study-rig-eye-test/propsrig/l_tlid/lid_updn/value',
        points: [
          { id: 'pt_l_u_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_l_u_1', stamp: 2.0, value: 0.0 },
          { id: 'pt_l_u_2', stamp: 2.15, value: 0.85 },
          { id: 'pt_l_u_3', stamp: 2.3, value: 0.0 },
          { id: 'pt_l_u_4', stamp: 4.0, value: 0.0 },
        ],
      },
      {
        id: 'track_r_curvedn',
        name: 'Right Lid Curve Down',
        animatableId: 'rig/study-rig-eye-test/propsrig/r_tlid/curvedn/value',
        channel: 'rig/study-rig-eye-test/propsrig/r_tlid/curvedn/value',
        points: [
          { id: 'pt_r_c_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_r_c_1', stamp: 2.0, value: 0.0 },
          { id: 'pt_r_c_2', stamp: 2.15, value: 0.85 },
          { id: 'pt_r_c_3', stamp: 2.3, value: 0.0 },
          { id: 'pt_r_c_4', stamp: 4.0, value: 0.0 },
        ],
      },
      {
        id: 'track_r_lid_updn',
        name: 'Right Lid Up Down',
        animatableId: 'rig/study-rig-eye-test/propsrig/r_tlid/lid_updn/value',
        channel: 'rig/study-rig-eye-test/propsrig/r_tlid/lid_updn/value',
        points: [
          { id: 'pt_r_u_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_r_u_1', stamp: 2.0, value: 0.0 },
          { id: 'pt_r_u_2', stamp: 2.15, value: 0.85 },
          { id: 'pt_r_u_3', stamp: 2.3, value: 0.0 },
          { id: 'pt_r_u_4', stamp: 4.0, value: 0.0 },
        ],
      },
    ],
  },
  setup: {
    player: {
      loop_mode: 'loop',
      speed: 1.0,
    },
  },
};

export const gazeSweepAnimation: AnimationAsset = {
  id: 'gaze_sweep',
  clip: {
    id: 'gaze_sweep',
    name: 'Gaze Sweep',
    duration: 6.0,
    groups: [],
    tracks: [
      {
        id: 'track_l_gaze_x',
        name: 'Left Eye Gaze X',
        animatableId: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/translation/x',
        channel: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/translation/x',
        points: [
          { id: 'pt_l_gx_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_l_gx_1', stamp: 1.5, value: 0.8 }, // Look left
          { id: 'pt_l_gx_2', stamp: 3.0, value: 0.0 }, // Look straight
          { id: 'pt_l_gx_3', stamp: 4.5, value: -0.8 }, // Look right
          { id: 'pt_l_gx_4', stamp: 6.0, value: 0.0 },
        ],
      },
      {
        id: 'track_r_gaze_x',
        name: 'Right Eye Gaze X',
        animatableId: 'rig/study-rig-eye-test/propsrig/r_eyecontrol/translation/x',
        channel: 'rig/study-rig-eye-test/propsrig/r_eyecontrol/translation/x',
        points: [
          { id: 'pt_r_gx_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_r_gx_1', stamp: 1.5, value: -0.7 }, // Look left
          { id: 'pt_r_gx_2', stamp: 3.0, value: 0.0 },
          { id: 'pt_r_gx_3', stamp: 4.5, value: 0.7 }, // Look right
          { id: 'pt_r_gx_4', stamp: 6.0, value: 0.0 },
        ],
      },
    ],
  },
  setup: {
    player: {
      loop_mode: 'loop',
      speed: 1.0,
    },
  },
};

export const cheeksPulseAnimation: AnimationAsset = {
  id: 'cheeks_pulse',
  clip: {
    id: 'cheeks_pulse',
    name: 'Cheeks Pulse',
    duration: 3.0,
    groups: [],
    tracks: [
      {
        id: 'track_cheek1_opacity',
        name: 'Left Cheek Opacity',
        animatableId: 'rig/study-rig-eye-test/propsrig/cylinder001/opacity/value',
        channel: 'rig/study-rig-eye-test/propsrig/cylinder001/opacity/value',
        points: [
          { id: 'pt_c1_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_c1_1', stamp: 1.5, value: 0.8 }, // Blush on
          { id: 'pt_c1_2', stamp: 3.0, value: 0.0 }, // Blush off
        ],
      },
      {
        id: 'track_cheek2_opacity',
        name: 'Right Cheek Opacity',
        animatableId: 'rig/study-rig-eye-test/propsrig/cylinder002/opacity/value',
        channel: 'rig/study-rig-eye-test/propsrig/cylinder002/opacity/value',
        points: [
          { id: 'pt_c2_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_c2_1', stamp: 1.5, value: 0.8 },
          { id: 'pt_c2_2', stamp: 3.0, value: 0.0 },
        ],
      },
    ],
  },
  setup: {
    player: {
      loop_mode: 'loop',
      speed: 1.0,
    },
  },
};

export const smileOnceAnimation: AnimationAsset = {
  id: 'smile_once',
  clip: {
    id: 'smile_once',
    name: 'Smile Once',
    duration: 2.0,
    groups: [],
    tracks: [
      {
        id: 'track_l_gaze_z',
        name: 'Left Eye Gaze Z',
        animatableId: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/translation/z',
        channel: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/translation/z',
        points: [
          { id: 'pt_l_gz_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_l_gz_1', stamp: 0.5, value: 1.0 }, // Raise eyes
          { id: 'pt_l_gz_2', stamp: 1.5, value: 1.0 },
          { id: 'pt_l_gz_3', stamp: 2.0, value: 0.0 },
        ],
      },
      {
        id: 'track_r_gaze_z',
        name: 'Right Eye Gaze Z',
        animatableId: 'rig/study-rig-eye-test/propsrig/r_eyecontrol/translation/z',
        channel: 'rig/study-rig-eye-test/propsrig/r_eyecontrol/translation/z',
        points: [
          { id: 'pt_r_gz_0', stamp: 0.0, value: 0.0 },
          { id: 'pt_r_gz_1', stamp: 0.5, value: 1.0 },
          { id: 'pt_r_gz_2', stamp: 1.5, value: 1.0 },
          { id: 'pt_r_gz_3', stamp: 2.0, value: 0.0 },
        ],
      },
    ],
  },
  setup: {
    player: {
      loop_mode: 'once',
      speed: 1.0,
    },
  },
};

/**
 * Full 43-second performance clip stored externally in `public/animations/face1.json`
 * and loaded lazily via `loadAnimationAsset('face1')`.
 */
export const faceOneAnimation: AnimationAsset = {
  id: 'face1',
  clipUrl: '/animations/face1.json',
  clip: {
    id: 'face1',
    name: 'Face1 (embedded GLB performance animation)',
    duration: 43.417,
    groups: [],
    tracks: [],
  },
  setup: {
    player: {
      loop_mode: 'loop',
      speed: 1.0,
    },
  },
};

export const ALL_ANIMATIONS: AnimationAsset[] = [
  blinkAnimation,
  gazeSweepAnimation,
  cheeksPulseAnimation,
  smileOnceAnimation,
  faceOneAnimation,
];

const animationCache = new Map<string, AnimationAsset>();

/**
 * Resolves a public asset URL against Vite's `BASE_URL` for sub-path hosting.
 */
export function resolvePublicAssetUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('/') && import.meta.env.BASE_URL && import.meta.env.BASE_URL !== '/') {
    return `${import.meta.env.BASE_URL.replace(/\/$/, '')}${url}`;
  }
  return url;
}

/**
 * Loads an animation asset by ID, fetching and caching external JSON clips
 * (`clipUrl`) on first use. Returns `null` if the ID is not registered.
 */
export async function loadAnimationAsset(
  animationId: string,
  signal?: AbortSignal
): Promise<AnimationAsset | null> {
  const cached = animationCache.get(animationId);
  if (cached) return cached;

  const entry = ALL_ANIMATIONS.find((a) => a.id === animationId);
  if (!entry) return null;

  if (entry.clip.tracks.length > 0 || !entry.clipUrl) {
    animationCache.set(animationId, entry);
    return entry;
  }

  const response = await fetch(resolvePublicAssetUrl(entry.clipUrl), { signal });
  if (!response.ok) {
    throw new Error(`Failed to load animation "${animationId}" from ${entry.clipUrl}: ${response.status}`);
  }

  const fetched = (await response.json()) as Partial<AnimationAsset>;
  const hydrated: AnimationAsset = {
    ...entry,
    ...fetched,
    id: fetched.id ?? entry.id,
    clip: {
      ...entry.clip,
      ...(fetched.clip ?? {}),
    },
    setup: fetched.setup ?? entry.setup,
  };

  animationCache.set(animationId, hydrated);
  return hydrated;
}

/** Clears the in-memory animation cache (primarily for tests). */
export function clearAnimationCache(): void {
  animationCache.clear();
}
