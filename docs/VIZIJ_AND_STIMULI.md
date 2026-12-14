# Vizij Stimuli, Robot Bodies & Animations Guide

This starter ships with two minimal Vizij `.glb` faces (`public/faces/face_baseline.glb` and `public/faces/face_animation.glb`), a declarative robot-body bezel map (`src/config/robotBodies.ts`), and external JSON animation loading (`public/animations/`). This guide covers the common stimulus edits you may want to make without diving into Three.js or React internals.

---

## 1. Swapping or Adding `.glb` Vizij Faces

1. Export your 3D face model as a `.glb` from the Vizij Authoring Tool or Blender.
2. Drop the file into [`public/faces/`](../public/faces/) (for example, `public/faces/my_face.glb`).
3. Reference it in [`src/config/conditionConfig.ts`](../src/config/conditionConfig.ts) inside `STARTER_ROBOT_FACES`:

```typescript
{
  stimulusId: 'my_custom_face',
  label: 'My Custom Face',
  glbUrl: '/faces/my_face.glb',
  displayType: 'paper_robot',
  adjustments: {},
}
```

### Tuning Static Rig Adjustments with Admin Preview

You do not need to guess Vizij rig channel paths by hand:

1. Start the dev server (`npm run dev`) and open `http://localhost:5173/?preview=true`.
2. Select a condition, adjust sliders for eye color, gaze, eyebrows, mouth, or lighting, and inspect the result live.
3. Copy the exported `adjustments` object directly into your condition in `src/config/conditionConfig.ts`.

---

## 2. Swapping or Adding a Robot Body Bezel

Robot body frames are configured declaratively in [`src/config/robotBodies.ts`](../src/config/robotBodies.ts) — no TSX edits required.

Built-in `displayType` values:
- `'paper_robot'` (default, dark canvas)
- `'paper_robot_white'` (white canvas)
- `'rectangular'`
- `'circular'`
- `'none'` (full-bleed 3D canvas with no body frame)

### Adding Your Own Robot Body Image

1. Add a 1:1 square image of your robot body to [`public/images/`](../public/images/) (for example, `public/images/my_robot.png`).
2. Add an entry to `ROBOT_BODIES` in [`src/config/robotBodies.ts`](../src/config/robotBodies.ts):

```typescript
my_robot: {
  id: 'my_robot',
  label: 'My Custom Robot',
  imageUrl: '/images/my_robot.png',
  alt: 'My custom robot companion body',
  bezelClass: 'top-[14%] left-[18%] w-[64%] h-[42%] rounded-[8px]',
  overlayRadiusClass: 'rounded-[8px]',
  defaultCanvasBg: 'dark',
},
```

3. Set `displayType: 'my_robot'` on any condition in `src/config/conditionConfig.ts`.

---

## 3. Adding Animations or Vizij Programs

This template runs on `@vizij/runtime-react` (`^1.0.3`), `@vizij/render` (`^3.1.1`), and `@vizij/runtime` (`^9.2.0`), supporting three ways to animate a face:

### A. External JSON Animation Clips (`public/animations/`)

Large performance or keyframe clips live as JSON files in [`public/animations/`](../public/animations/) (see `public/animations/face1.json`) and are fetched on demand and cached via `loadAnimationAsset()` in [`src/config/animations.ts`](../src/config/animations.ts).

1. Place your clip JSON in `public/animations/my_clip.json` with `{ id, clip, setup }`.
2. Register it in `ALL_ANIMATIONS` inside [`src/config/animations.ts`](../src/config/animations.ts):

```typescript
export const myClipAnimation: AnimationAsset = {
  id: 'my_clip',
  clipUrl: '/animations/my_clip.json',
  clip: { id: 'my_clip', name: 'My Clip', duration: 10.0, groups: [], tracks: [] },
  setup: { player: { loop_mode: 'loop', speed: 1.0 } },
};
```

3. Reference `defaultAnimationId: 'my_clip'` on your condition in `src/config/conditionConfig.ts`.

> You can also constrain or shift an animated face without editing the clip by setting `animationClamps` or `animationOffsets` on the condition in `src/config/conditionConfig.ts`.

### B. Small Inline Keyframe Clips

Short procedural clips (`blink`, `gaze_sweep`, `cheeks_pulse`, `smile_once`) are defined inline in [`src/config/animations.ts`](../src/config/animations.ts) and can be referenced directly via `defaultAnimationId`.

### C. GLB-Bundled Animations & Vizij Programs

If your `.glb` includes embedded animations or a Vizij behavior/program graph, `VizijSceneViewer` supports them natively via the optional `program` prop (`'auto' | 'none' | string`). Pass `program="auto"` (or a named program ID) when rendering `<VizijSceneViewer />` / `<ViziJRobotFace />` to run bundled Vizij behaviors directly from the GLB.
