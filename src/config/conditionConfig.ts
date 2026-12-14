// src/config/conditionConfig.ts

import type { RobotDisplayType } from './robotBodies';

/**
 * ============================================================================
 * STUDY SETTINGS, STEP TOGGLES & 3D STIMULUS CONDITIONS
 * ============================================================================
 * This file is the primary place to configure:
 *   1. `STUDY_STEPS`     — Toggle study stages on/off (consent, demographics,
 *                          instructions, comments, bot detection).
 *   2. `EXPERIMENT_META` — Study title, ID, duration, screen requirements, and
 *                          baseline condition reference for analysis.
 *   3. `ROBOT_FACES`     — The list of 3D robot face conditions presented to
 *                          participants (using a Balanced Latin Square order).
 *
 * After editing this file (or `src/config/surveyConfig.ts`), run:
 *   node scripts/export-survey-schema.mjs
 * so `analysis/survey_schema.json` stays in sync with your live study.
 */

export interface StudyStepToggles {
  /** Show the Informed Consent screen (`experiment_docs/consent_form.md`). */
  enableConsent: boolean;
  /** Show the Demographics questionnaire (`DEMOGRAPHIC_QUESTIONS` in `surveyConfig.ts`). */
  enableDemographics: boolean;
  /** Show the Task Instructions screen before the first stimulus trial. */
  enableInstructions: boolean;
  /** Show the optional end-of-study Comments & Feedback screen after all trials. */
  enableComments: boolean;
  /**
   * Enable lightweight bot / automated-agent checks:
   * - Hidden honeypot field + pointer telemetry check on Consent
   * - "Leave this field blank" AI prompt-injection trap on Demographics
   */
  enableBotDetection: boolean;
}

/**
 * Toggle study flow stages in one place.
 * Disabled steps are skipped automatically in `ExperimentController`.
 */
export const STUDY_STEPS: StudyStepToggles = {
  enableConsent: true,
  enableDemographics: true,
  enableInstructions: true,
  enableComments: true,
  enableBotDetection: true,
};

export const EXPERIMENT_META = {
  studyTitle: 'Online 3D Robot Face Study',
  studyId: 'vizij_starter_study_v1',
  estimatedDurationMinutes: 10,
  minScreenWidthPx: 1024,
  allowMobile: false,
  /** Reference condition ID used by `analysis/build_report.py` for vs-baseline comparisons. */
  baselineConditionId: 'baseline_static',
  steps: STUDY_STEPS,
};

/**
 * Optional study variant for running two parallel condition sets from the same
 * deployment (e.g. `/a` or `?variant=static` vs. `/b` or `?variant=dynamic`).
 * Most studies only need the default `'dynamic'` set defined in `ROBOT_FACES`.
 */
export type ExperimentVariant = 'static' | 'dynamic';

/** Unique identifier for each stimulus condition in `ROBOT_FACES`. */
export type ConditionId = string;

export const FIXED_VISUAL_SETTINGS: {
  spacingDensity: 'compact' | 'comfortable' | 'spacious';
  contrastRatio: 'normal' | 'high';
  showVisualGuides: boolean;
  guidelineTitle: string;
} = {
  spacingDensity: 'comfortable',
  contrastRatio: 'normal',
  showVisualGuides: false,
  guidelineTitle: 'Standard Layout',
};

export interface RobotFaceStimulus {
  /** Unique condition ID logged to Firestore (`condition_name` / `stimulus_id`). */
  stimulusId: string;
  /** Human-readable label shown in Admin Preview (`?preview=true`) and analysis reports. */
  label?: string;
  /** Optional short description of what this condition tests. */
  description?: string;
  /** Path to a Vizij `.glb` file in `public/faces/` (e.g. `/faces/face_baseline.glb`). */
  glbUrl: string;
  /** Static Vizij rig channel overrides applied to this stimulus. */
  adjustments: Record<string, number>;
  /**
   * Optional per-channel clamps applied while `defaultAnimationId` is playing
   * (e.g. capping eyelid height at 0.85 while still letting blinks close to 0).
   */
  animationClamps?: Record<string, { min?: number; max?: number }>;
  /**
   * Optional rest-position shifts applied relative to the animation's starting
   * pose so the animation keeps its relative motion around a new center.
   */
  animationOffsets?: Record<string, number>;
  /** Robot bezel / screen frame style (see `src/config/robotBodies.ts`). */
  displayType?: RobotDisplayType;
  /** Optional animation clip ID from `src/config/animations.ts` (omit for static faces). */
  defaultAnimationId?: string;
  /** Optional GLB-bundled Vizij program/behavior (`'auto'`, `'none'`, or program name). */
  program?: 'auto' | 'none' | string;
  /** Background color behind the 3D canvas. */
  canvasBgColor?: 'dark' | 'white';
}

/**
 * Starter set of 3 example conditions demonstrating:
 *   1. A static baseline face (`/faces/face_baseline.glb`)
 *   2. An animated baseline face (`/faces/face_animation.glb` + `'face1'` clip)
 *   3. A customized variant overriding Vizij rig channels (blue eyes + eyebrows)
 *
 * Add, remove, or edit entries here to define your own study conditions.
 */
export const STARTER_ROBOT_FACES: RobotFaceStimulus[] = [
  {
    stimulusId: 'baseline_static',
    label: 'Baseline (Static)',
    description: 'Default static robot face with no animation.',
    glbUrl: '/faces/face_baseline.glb',
    displayType: 'paper_robot',
    adjustments: {},
  },
  {
    stimulusId: 'baseline_animated',
    label: 'Baseline (Animated)',
    description: 'Default robot face playing the bundled idle/expressive animation.',
    glbUrl: '/faces/face_animation.glb',
    defaultAnimationId: 'face1',
    displayType: 'paper_robot',
    adjustments: {},
  },
  {
    stimulusId: 'custom_variant',
    label: 'Custom Variant (Blue Eyes & Eyebrows)',
    description: 'Example condition showing how to override Vizij rig channels.',
    glbUrl: '/faces/face_animation.glb',
    defaultAnimationId: 'face1',
    displayType: 'paper_robot',
    adjustments: {
      'rig/study-rig-eye-test/propsrig/l_sclera/color/r': 0.0,
      'rig/study-rig-eye-test/propsrig/l_sclera/color/g': 0.5,
      'rig/study-rig-eye-test/propsrig/l_sclera/color/b': 1.0,
      'rig/study-rig-eye-test/propsrig/l_sclera/opacity/value': 1.0,
      'rig/study-rig-eye-test/propsrig/r_sclera/color/r': 0.0,
      'rig/study-rig-eye-test/propsrig/r_sclera/color/g': 0.5,
      'rig/study-rig-eye-test/propsrig/r_sclera/color/b': 1.0,
      'rig/study-rig-eye-test/propsrig/r_sclera/opacity/value': 1.0,
      'rig/study-rig-eye-test/propsrig/lbrow/opacity/value': 1.0,
      'rig/study-rig-eye-test/propsrig/rbrow/opacity/value': 1.0,
    },
  },
];

/** Canonical condition list used by the default study flow and Admin Preview. */
export const ROBOT_FACES: RobotFaceStimulus[] = STARTER_ROBOT_FACES;

/** Alias kept for compatibility with variant-aware helpers. */
export const DYNAMIC_ROBOT_FACES: RobotFaceStimulus[] = STARTER_ROBOT_FACES;

/**
 * Static-only derivation of `STARTER_ROBOT_FACES` used when the study is opened
 * with `?variant=static` (or `/a`). Every stimulus uses `face_baseline.glb` with
 * animation disabled while preserving its rig adjustments.
 */
export const STATIC_ROBOT_FACES: RobotFaceStimulus[] = STARTER_ROBOT_FACES.map((face) => ({
  ...face,
  glbUrl: '/faces/face_baseline.glb',
  defaultAnimationId: undefined,
  adjustments: { ...face.adjustments, ...face.animationOffsets },
  animationOffsets: undefined,
  animationClamps: undefined,
}));

export function getRobotFacesForVariant(variant: ExperimentVariant): RobotFaceStimulus[] {
  return variant === 'static' ? STATIC_ROBOT_FACES : DYNAMIC_ROBOT_FACES;
}
