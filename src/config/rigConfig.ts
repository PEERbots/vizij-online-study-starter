export interface RigControllerDef {
  path: string;
  label: string;
  category: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

// Fallback rig controller paths for instant offline tuning
export const BASE_RIG_CONTROLLERS: RigControllerDef[] = [
  // 3D Model Rotation Controls
  { path: 'rig/study-rig-eye-test/propsrig/bg_geo/rotation/x', label: 'Rotation Pitch (X)', category: 'Rotation (X, Y, Z)', min: -3.14, max: 3.14, step: 1.57, defaultValue: 0 },
  { path: 'rig/study-rig-eye-test/propsrig/bg_geo/rotation/y', label: 'Rotation Yaw (Y)', category: 'Rotation (X, Y, Z)', min: -3.14, max: 3.14, step: 1.57, defaultValue: 0 },
  { path: 'rig/study-rig-eye-test/propsrig/bg_geo/rotation/z', label: 'Rotation Roll (Z)', category: 'Rotation (X, Y, Z)', min: -3.14, max: 3.14, step: 1.57, defaultValue: 0 },

  // Gaze & Eye Positions
  { path: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/translation/x', label: 'Gaze X (Left/Right)', category: 'Eyes & Gaze', min: -1.2, max: 1.2, step: 0.05, defaultValue: 0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/translation/z', label: 'Gaze Y (Up/Down)', category: 'Eyes & Gaze', min: -1.2, max: 1.5, step: 0.05, defaultValue: 0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/scale/x', label: 'Eye Scale X', category: 'Eyes & Gaze', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/scale/y', label: 'Eye Scale Y', category: 'Eyes & Gaze', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_eyecontrol/scale/z', label: 'Eye Scale Z', category: 'Eyes & Gaze', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_lidgeo/scale/z', label: 'Eye Sclera Scale Z', category: 'Eyes & Gaze', min: 0.5, max: 2.5, step: 0.05, defaultValue: 1.0 },

  // Iris & Pupil
  { path: 'rig/study-rig-eye-test/propsrig/l_iris/color/r', label: 'Iris Color Red', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_iris/color/g', label: 'Iris Color Green', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_iris/color/b', label: 'Iris Color Blue', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_iris/opacity/value', label: 'Iris Opacity', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_pupil/opacity/value', label: 'Pupil Opacity', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_pupil/color/r', label: 'Pupil Color Red', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_pupil/color/g', label: 'Pupil Color Green', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_pupil/color/b', label: 'Pupil Color Blue', category: 'Iris & Pupil', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },

  // Eyelids & Morphs
  { path: 'rig/study-rig-eye-test/propsrig/l_tlid/curvedn/value', label: 'Top Lid Curvedn', category: 'Eyelids & Morphs', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_tlid/lid_updn/value', label: 'Top Lid Up/Dn', category: 'Eyelids & Morphs', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/l_tlid/curveup/value', label: 'Top Lid CurveUp', category: 'Eyelids & Morphs', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },

  // Eyebrows
  { path: 'rig/study-rig-eye-test/propsrig/lbrow/opacity/value', label: 'Eyebrows Opacity', category: 'Eyebrows', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/lbrow/color/r', label: 'Eyebrows Color Red', category: 'Eyebrows', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/lbrow/color/g', label: 'Eyebrows Color Green', category: 'Eyebrows', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/lbrow/color/b', label: 'Eyebrows Color Blue', category: 'Eyebrows', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/lbrow/translation/z', label: 'Eyebrows Translation Z', category: 'Eyebrows', min: -1.0, max: 1.0, step: 0.05, defaultValue: 0.0 },

  // Mouth & Teeth
  { path: 'rig/study-rig-eye-test/propsrig/mouth/opacity/value', label: 'Mouth Opacity', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/mouthblack/opacity/value', label: 'Mouth Interior Opacity', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/mouthblack/color/r', label: 'Mouth Interior Red', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/mouthblack/color/g', label: 'Mouth Interior Green', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/mouthblack/color/b', label: 'Mouth Interior Blue', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/topteeth/opacity/value', label: 'Top Teeth Opacity', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/bottom_teeth/opacity/value', label: 'Bottom Teeth Opacity', category: 'Mouth & Teeth', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/bottom_teeth/jawud/value', label: 'Jaw Up/Down', category: 'Mouth & Teeth', min: -1.0, max: 1.0, step: 0.05, defaultValue: 0.0 },

  // Cheeks (Blush)
  { path: 'rig/study-rig-eye-test/propsrig/cylinder001/opacity/value', label: 'Cheeks Opacity', category: 'Cheeks', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/cylinder001/color/r', label: 'Cheeks Color Red', category: 'Cheeks', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/cylinder001/color/g', label: 'Cheeks Color Green', category: 'Cheeks', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.35 },
  { path: 'rig/study-rig-eye-test/propsrig/cylinder001/color/b', label: 'Cheeks Color Blue', category: 'Cheeks', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.68 },

  // Ears & Nose & Hair
  { path: 'rig/study-rig-eye-test/propsrig/plane006/opacity/value', label: 'Ears Opacity', category: 'Ears & Nose & Hair', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/plane005/opacity/value', label: 'Hair Opacity', category: 'Ears & Nose & Hair', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/cylinder/opacity/value', label: 'Nose Opacity', category: 'Ears & Nose & Hair', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },

  // Colors & Background
  { path: 'rig/study-rig-eye-test/propsrig/facegeo/color/r', label: 'Face Screen Red', category: 'Colors & Screen', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/facegeo/color/g', label: 'Face Screen Green', category: 'Colors & Screen', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/facegeo/color/b', label: 'Face Screen Blue', category: 'Colors & Screen', min: 0.0, max: 1.0, step: 0.05, defaultValue: 0.0 },
  { path: 'rig/study-rig-eye-test/propsrig/bg_geo/color/r', label: 'Robot Surround Red', category: 'Colors & Screen', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/bg_geo/color/g', label: 'Robot Surround Green', category: 'Colors & Screen', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
  { path: 'rig/study-rig-eye-test/propsrig/bg_geo/color/b', label: 'Robot Surround Blue', category: 'Colors & Screen', min: 0.0, max: 1.0, step: 0.05, defaultValue: 1.0 },
];
