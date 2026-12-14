# Study Analysis Report Generator

Generates a self-contained HTML analysis report for your study directly from
Cloud Firestore or a local JSON export.

The report is **auto-derived** from your study's configuration:
- Condition means vs. baseline with Bonferroni-corrected paired *t*-tests for every Likert/numeric scale
- Condition × option heatmaps for every multi-select (`checkbox_group`) and single-choice (`radio`) trial question
- Side-by-side qualitative response tables for every `text` / `textarea` trial question
- Dynamic demographics table (automatically hidden if demographics are disabled)
- Per-participant trial order and response-time cards, plus post-study comments

Everything is computed in Python — the generated HTML file embeds the computed JSON and renders offline in any browser with zero external requests.

## 1. Export Your Survey Schema

Whenever you edit `src/config/surveyConfig.ts` or `src/config/conditionConfig.ts`, export the schema from the repository root:

```sh
node scripts/export-survey-schema.mjs
```

This writes `analysis/survey_schema.json`, which `build_report.py` loads automatically.

> **No schema file?** `build_report.py` still works! It gracefully auto-discovers numeric scales, multi-select arrays, categorical options, qualitative text fields, and demographic columns directly from your Firestore `trial_logs` and `demographics` collections — and also picks up any extra fields logged alongside your schema.

## 2. One-Time Setup (Live Firestore)

Local JSON analysis (`--input`) requires **only Python 3.10+** (no `pip install` needed).

To pull live data straight from Cloud Firestore:

```sh
cd analysis
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
gcloud auth application-default login
```

You need read access to your Firebase project's Firestore database (`sessions`, `demographics`, and `trial_logs` collections).

## 3. Running the Report Generator

### Option A: Pull live from Firestore

```sh
# Include all completed sessions (reads project ID from .firebaserc or FIREBASE_PROJECT_ID)
./analysis/.venv/bin/python analysis/build_report.py --project your-firebase-project-id --all

# Include only sessions completed on/after a UTC date or timestamp
./analysis/.venv/bin/python analysis/build_report.py --project your-firebase-project-id --since 2026-09-17
./analysis/.venv/bin/python analysis/build_report.py --project your-firebase-project-id --since 2026-09-17T04:00:00Z --out pilot_report.html

# Inspect specific session IDs (incomplete ones are shown separately rather than dropped)
./analysis/.venv/bin/python analysis/build_report.py --project your-firebase-project-id --session-ids sess_1,sess_2
```

On macOS, you can also double-click `analysis/run_report.command` and follow the prompts.

### Option B: Analyze a local JSON export (no cloud auth or pip packages needed)

Pass `--input` pointing to either:
- A single JSON file containing `{"sessions": [...], "demographics": [...], "trial_logs": [...]}`
- A directory containing `sessions.json`, `demographics.json`, and `trial_logs.json`

```sh
python3 analysis/build_report.py --input path/to/export.json
python3 analysis/build_report.py --input path/to/export.json --schema analysis/survey_schema.json --out report.html
```

### All CLI Flags

| Flag | Description |
| --- | --- |
| `--schema <path>` | Path to `survey_schema.json` (defaults to `analysis/survey_schema.json` if present; auto-discovers if missing). |
| `--input <path>` | Local JSON file or directory of collection JSON files. Omit to query live Firestore. |
| `--project <id>` | Firebase / Google Cloud project ID for live Firestore queries (falls back to `FIREBASE_PROJECT_ID` or `.firebaserc`). |
| `--since <ISO>` | UTC cutoff date/time on `completed_at` (e.g., `2026-09-17` or `2026-09-17T04:00:00Z`). |
| `--session-ids <csv>` | Comma-separated list of `session_id` values to include. |
| `--all` | Include all completed sessions (default when `--input` is used without `--since`/`--session-ids`). |
| `--out <path>` | Output HTML file path (defaults to `analysis/report_<scope>.html`). |

## Privacy Note

Generated HTML reports (`analysis/report_*.html`) are gitignored because they embed participant demographics, free-text responses, and comments. Treat generated reports the same way you treat raw study data before sharing.

## Running Tests

Verify the report generator locally using Python's built-in `unittest` (no extra dependencies required):

```sh
python3 -m unittest analysis/test_build_report.py
```

## Files

- `build_report.py` — Loads `survey_schema.json` (plus auto-discovery), pulls Firestore or local JSON, computes statistics, and renders the HTML report.
- `report_template.html` — Self-contained report layout, styles, and dynamic rendering JS (`__DATA_JSON__` placeholder).
- `survey_schema.json` — Auto-generated from `src/config/` via `node scripts/export-survey-schema.mjs`.
- `requirements.txt` — Python dependencies for live Firestore access.
- `run_report.command` — Double-clickable macOS launcher for quick report rebuilds.
- `test_build_report.py` — Unit and end-to-end tests using synthetic Firestore-shaped fixtures.
