# Study Customization Guide

This template is designed around a **config-first** workflow: you edit Markdown protocol files, declarative TypeScript survey/condition configs, and regenerate the analysis schema without touching React components or database code.

---

## 1. Edit Study Protocol Text (`experiment_docs/`)

Participant-facing text is stored as plain Markdown files in [`experiment_docs/`](../experiment_docs/). Edit the `[YOUR ...]` placeholders in each file:

| File | Where It Appears |
| :--- | :--- |
| `experiment_docs/intro.md` | Main welcome screen text (right column) |
| `experiment_docs/intro_left.md` | Welcome screen sidebar (left column — overview, duration, requirements) |
| `experiment_docs/consent_form.md` | Informed consent screen (participants scroll to the bottom before agreeing) |
| `experiment_docs/debrief.md` | Final debriefing and thank-you screen shown upon completion |

The folder also includes `demographic_questions.md` and `per_face_questions.md` as human-readable reference copies of the default questionnaire. The live questions rendered in the app come from `src/config/surveyConfig.ts` (below).

---

## 2. Toggle Study Steps & Metadata (`src/config/conditionConfig.ts`)

Open [`src/config/conditionConfig.ts`](../src/config/conditionConfig.ts) to configure your study's metadata and turn major stages on or off in one place:

```typescript
export const STUDY_STEPS: StudyStepToggles = {
  enableConsent: true,       // Informed consent screen (experiment_docs/consent_form.md)
  enableDemographics: true,  // Demographics questionnaire (DEMOGRAPHIC_QUESTIONS)
  enableInstructions: true,  // Task instructions screen before the first trial
  enableComments: true,      // Optional end-of-study open-ended feedback screen
  enableBotDetection: true,  // Honeypot, pointer telemetry, and AI prompt-injection trap
};

export const EXPERIMENT_META = {
  studyTitle: 'Online 3D Robot Face Study',
  studyId: 'vizij_starter_study_v1',
  estimatedDurationMinutes: 10,
  minScreenWidthPx: 1024,
  allowMobile: false,
  baselineConditionId: 'baseline_static',
  steps: STUDY_STEPS,
};
```

Disabled steps are automatically skipped by `ExperimentController` during navigation.

### Defining Your Stimulus Conditions (`STARTER_ROBOT_FACES` / `ROBOT_FACES`)

In the same file, edit `STARTER_ROBOT_FACES` (also exported as `ROBOT_FACES`) to define the conditions participants evaluate. The starter includes 3 example conditions (`baseline_static`, `baseline_animated`, `custom_variant`). Conditions are automatically counterbalanced across participants using a Balanced Latin Square.

See [`docs/VIZIJ_AND_STIMULI.md`](VIZIJ_AND_STIMULI.md) for details on swapping `.glb` face models, robot body bezels, rig adjustments, and animations.

---

## 3. Add or Edit Survey Questions (`src/config/surveyConfig.ts`)

All trial and demographic questions are declared in [`src/config/surveyConfig.ts`](../src/config/surveyConfig.ts). Changes automatically propagate to:

1. **UI rendering** (`DynamicSurveyRenderer.tsx`)
2. **Form validation** (`validateSurvey`)
3. **Browser refresh persistence** (`localStorage` via Zustand)
4. **Cloud Firestore logging** (`trial_logs` and `demographics` collections — every question `id` is stored as a top-level field)
5. **Automated analysis reports** (via `scripts/export-survey-schema.mjs`)

### Supported Question Types

| Type | Use Case | Key Properties |
| :--- | :--- | :--- |
| `likert_group` | Compact card of bipolar Likert scales | `items: [{ id, key, label, leftAnchor, rightAnchor, min, max }]`, `randomizeItems?` |
| `likert` | Standalone bipolar rating scale | `leftAnchor`, `rightAnchor`, `min`, `max`, `step?` |
| `radio` | Single-choice selection | `options: [{ value, label }]`, `allowSelfDescribe?`, `selfDescribeValue?` |
| `checkbox_group` | Multi-select checkboxes | `options: [{ value, label }]`, `noneOptionValue?` |
| `text` | Short single-line text input | `placeholder?`, `minLength?` |
| `textarea` | Multi-line open-ended response | `placeholder?`, `minLength?`, `rows?` |

### Example: Adding a New Trial Question

Append an entry to `TRIAL_QUESTIONS` in `src/config/surveyConfig.ts`:

```typescript
{
  id: 'perceived_warmth',
  type: 'likert',
  title: 'Perceived Warmth',
  description: 'How warm did this robot face feel?',
  leftAnchor: 'Cold',
  rightAnchor: 'Warm',
  min: 1,
  max: 5,
  required: true,
}
```

You can also adjust the minimum stimulus observation timer before questions unlock via `POST_TRIAL_QUESTIONS.minInspectionTimeSeconds` in `src/config/surveyConfig.ts`.

---

## 4. Run the Auto-Derived Analysis Report (`analysis/`)

Whenever you change `src/config/conditionConfig.ts` or `src/config/surveyConfig.ts`, export the updated survey schema so the Python report generator automatically builds charts, summary tables, and vs-baseline comparisons for your exact questions and conditions:

```bash
# 1. Export analysis/survey_schema.json from your TypeScript configs
node scripts/export-survey-schema.mjs
```

### Generate a Report from Live Firestore Data

```bash
# One-time Python & Google Cloud auth setup
pip install -r analysis/requirements.txt
gcloud auth application-default login

# Generate an HTML report for all sessions (or filter by date / session IDs)
python3 analysis/build_report.py --project your-firebase-project-id --all
python3 analysis/build_report.py --project your-firebase-project-id --since 2026-09-17
python3 analysis/build_report.py --project your-firebase-project-id --session-ids id1,id2
```

> If you omit `--project`, `build_report.py` reads the `FIREBASE_PROJECT_ID` environment variable or falls back to `.firebaserc`.

### Generate a Report Offline from a Local JSON Export

No Python dependencies beyond the standard library are required when running against a local JSON export (`{ "sessions": [...], "demographics": [...], "trial_logs": [...] }` or a directory containing `sessions.json`, `demographics.json`, and `trial_logs.json`):

```bash
python3 analysis/build_report.py --input export.json --out report.html
```

Optional flags:
- `--schema <path>` — path to a custom schema JSON (defaults to `analysis/survey_schema.json` if present; otherwise auto-discovers fields directly from the data).
- `--out <path.html>` — output path for the generated self-contained HTML report.

See [`analysis/README.md`](../analysis/README.md) for full details.
