# Vizij Online Study Starter

A template repository for running online Human-Robot Interaction (HRI) perception studies with 3D [Vizij](https://github.com/PEERbots) robot faces, **Cloud Firestore** data logging, **Prolific** recruitment integration, and an **auto-derived HTML analysis report**.

Built with React 19, TypeScript, Vite, Tailwind CSS, Zustand, Firebase, and `@vizij/runtime-react`.

---

## Quickstart ("Use this template")

1. Click **Use this template → Create a new repository** on GitHub, then clone your new repo:

```bash
git clone https://github.com/<your-org>/<your-study-repo>.git
cd <your-study-repo>
npm install
```

2. Create your local environment file from the template:

```bash
cp .env.example .env
```

3. Start the local development server:

```bash
npm run dev
```

Visit `http://localhost:5173` to walk through the participant flow, or `http://localhost:5173/?preview=true` to open the Admin Stimulus Preview & Rig Tuner.

> **No Firebase account needed to try it out:** When `.env` is unconfigured, the app runs normally in local mode and logs survey submissions to the browser console.

---

## Customize Your Study in 3 Steps

1. **Edit study text (`experiment_docs/`):** Replace the `[YOUR ...]` placeholders in `intro.md`, `intro_left.md`, `consent_form.md`, and `debrief.md`.
2. **Configure steps, conditions, and questions (`src/config/`):**
   - Toggle stages (`enableConsent`, `enableDemographics`, `enableInstructions`, `enableComments`, `enableBotDetection`) and edit your stimulus conditions in [`src/config/conditionConfig.ts`](src/config/conditionConfig.ts).
   - Add, edit, or remove Likert scales, open-ended prompts, multiple-choice items, and demographic questions in [`src/config/surveyConfig.ts`](src/config/surveyConfig.ts).
   - Export the updated analysis schema with `node scripts/export-survey-schema.mjs`.
3. **Deploy & recruit on Prolific:**
   - Connect your Firebase project (`.firebaserc`, `.env`, `firestore.rules`) and push to `main` for automatic Firebase Hosting deploys.
   - Paste your hosted URL with Prolific query parameters into your Prolific study setup.

---

## Documentation Guides

| Guide | What It Covers |
| :--- | :--- |
| [**Study Customization**](docs/STUDY_CUSTOMIZATION.md) | Editing `experiment_docs/*.md`, writing survey questions in `src/config/surveyConfig.ts`, toggling study steps, and running the auto-derived analysis report. |
| [**Firebase Setup & Deployment**](docs/FIREBASE_SETUP.md) | Creating a Firebase project, enabling Firestore + Hosting, deploying `firestore.rules`, setting up `.env`, and configuring GitHub Actions deploy secrets. |
| [**Prolific Setup & Participant Flow**](docs/PROLIFIC_SETUP.md) | Prolific study URL template, completion & failed/attention-check codes, local vs. pilot vs. Prolific modes, and bot-detection controls. |
| [**Vizij Stimuli, Robot Bodies & Animations**](docs/VIZIJ_AND_STIMULI.md) | Swapping `.glb` Vizij face models, customizing robot body bezels in `src/config/robotBodies.ts`, and adding external JSON animations or Vizij programs. |
| [**Analysis Pipeline**](analysis/README.md) | Exporting Firestore data and generating self-contained HTML reports with `analysis/build_report.py`. |

---

## Key Features

- **Config-Driven Surveys & Auto-Logging:** Questions defined in `src/config/surveyConfig.ts` automatically render in the UI, validate required answers, persist across refreshes in `localStorage`, log directly to Cloud Firestore (`trial_logs` and `demographics`), and drive the HTML analysis report.
- **Balanced Latin Square Counterbalancing:** Automatically counterbalances condition presentation order across participants.
- **Prolific-Ready Flow:** Captures and preserves `PROLIFIC_PID`, `STUDY_ID`, and `SESSION_ID` across URL steps (`?step=welcome`, `consent`, `demographics`, `instructions`, `trial`, `comments`, `complete`), supports pilot testing mode (`?pilot=true`), and handles completion/disqualification redirects.
- **Admin Preview (`?preview=true`):** Inspect every stimulus condition, tune Vizij rig sliders live, and copy `adjustments` directly into `src/config/conditionConfig.ts`.
- **Auto-Derived Analysis Report:** Run `node scripts/export-survey-schema.mjs` followed by `python3 analysis/build_report.py` to generate a self-contained HTML report for your exact conditions and questions—no manual Python edits required.

---

## Commands

```bash
npm run dev                         # Start local dev server (http://localhost:5173)
npm run lint                        # Run oxlint
npm test                            # Run Vitest unit & round-trip tests
npm run build                       # Type-check and build production bundle to dist/
node scripts/export-survey-schema.mjs  # Export analysis/survey_schema.json from TS configs
```

---

## Project Structure

```text
vizij-online-study-starter/
├── .github/workflows/          # CI (lint, test, build) + template-ready Firebase Hosting deploys
├── analysis/                   # Auto-derived HTML report generator (build_report.py)
├── docs/                       # Practical guides (Firebase, Prolific, Study Customization, Vizij)
├── experiment_docs/            # Participant-facing Markdown (intro, consent, debrief)
├── public/
│   ├── animations/             # External JSON animation clips (e.g., face1.json)
│   ├── faces/                  # Starter Vizij 3D face GLBs (face_baseline.glb, face_animation.glb)
│   └── images/                 # Robot body bezel images
├── scripts/
│   └── export-survey-schema.mjs # Exports analysis/survey_schema.json from src/config/
├── src/
│   ├── components/             # ExperimentController, DynamicSurveyRenderer, VizijSceneViewer, AdminPreview
│   ├── config/                 # conditionConfig.ts, surveyConfig.ts, robotBodies.ts, animations.ts
│   ├── hooks/                  # useProlificParams.ts, useVizijInputSync.ts
│   ├── store/                  # Zustand session persistence (useExperimentStore.ts)
│   └── utils/                  # firestoreClient.ts, experimentalDesign.ts, surveyUtils.ts
├── .env.example                # Firebase & Prolific environment variable template
├── .firebaserc                 # Firebase project alias (set to your project ID)
├── firebase.json               # Firebase Hosting + Firestore rules config
└── firestore.rules             # Write-only participant Firestore security rules
```