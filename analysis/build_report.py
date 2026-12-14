#!/usr/bin/env python3
"""
Build a self-contained HTML analysis report for a Vizij online study.

The report structure (study title, conditions, Likert scales, categorical/multi-select
questions, qualitative text fields, and demographics) is automatically derived from
`analysis/survey_schema.json` (exported via `node scripts/export-survey-schema.mjs`)
and gracefully auto-discovers any extra fields present in the data — or works with
no schema file at all.

Data sources:
  1. Live Firestore (`--project <firebase-project-id>` or `FIREBASE_PROJECT_ID` env var)
  2. Local JSON export (`--input <export.json | export_dir/>`)

Usage:
    python3 analysis/build_report.py --project my-firebase-project --since 2026-09-17
    python3 analysis/build_report.py --project my-firebase-project --all
    python3 analysis/build_report.py --input export.json --schema analysis/survey_schema.json
    python3 analysis/build_report.py --input export.json --session-ids s1,s2,s3 --out report.html

Dependencies:
  - Pure Python 3.10+ standard library for local JSON inputs (zero external packages needed).
  - `google-cloud-firestore` (from analysis/requirements.txt) when pulling live from Firestore.
  - `scipy` is used automatically for paired t-tests if installed; otherwise an accurate
    built-in pure-Python Student-t p-value implementation is used.
"""
from __future__ import annotations

import argparse
import json
import math
import os
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
TEMPLATE_PATH = HERE / "report_template.html"
DEFAULT_SCHEMA_PATH = HERE / "survey_schema.json"

# Known system/metadata columns excluded from auto-discovered survey fields.
TRIAL_META_KEYS = {
    "document_id",
    "session_id",
    "prolific_pid",
    "study_id",
    "session_type",
    "experiment_variant",
    "variant_status",
    "trial_number",
    "condition_name",
    "stimulus_id",
    "response_time_ms",
    "hover_count",
    "server_timestamp",
    "created_at",
    "updated_at",
    "timestamp",
    "completed_at",
    "started_at",
}

DEMO_META_KEYS = {
    "document_id",
    "session_id",
    "prolific_pid",
    "study_id",
    "session_type",
    "experiment_variant",
    "duration_ms",
    "ai_trap",
    "server_timestamp",
    "created_at",
    "updated_at",
    "timestamp",
}

# Optional scipy for paired t-tests; pure-Python fallback is always available.
try:
    from scipy import stats as _scipy_stats  # type: ignore
except ImportError:
    _scipy_stats = None


# ---------------------------- math / stats helpers ---------------------------

def _betacf(a: float, b: float, x: float) -> float:
    """Continued fraction evaluation for the regularized incomplete beta function."""
    max_iter = 200
    eps = 3.0e-12
    fpmin = 1.0e-30

    qab = a + b
    qap = a + 1.0
    qam = a - 1.0
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < fpmin:
        d = fpmin
    d = 1.0 / d
    h = d

    for m in range(1, max_iter + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        h *= d * c

        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def _betainc(a: float, b: float, x: float) -> float:
    """Regularized incomplete beta function I_x(a, b)."""
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    bt = math.exp(
        math.lgamma(a + b)
        - math.lgamma(a)
        - math.lgamma(b)
        + a * math.log(x)
        + b * math.log(1.0 - x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return bt * _betacf(a, b, x) / a
    return 1.0 - bt * _betacf(b, a, 1.0 - x) / b


def paired_ttest(xs: list[float], ys: list[float]) -> tuple[float | None, float | None]:
    """Two-tailed paired Student t-test for xs vs ys.

    Returns (t_stat, p_val), or (None, None) if variance is zero or n < 2.
    """
    n = len(xs)
    if n < 2 or n != len(ys):
        return None, None
    diffs = [x - y for x, y in zip(xs, ys)]
    mean_d = sum(diffs) / n
    var_d = sum((d - mean_d) ** 2 for d in diffs) / (n - 1)
    if var_d <= 0.0:
        return None, None

    if _scipy_stats is not None:
        t_stat, p_val = _scipy_stats.ttest_rel(xs, ys)
        if math.isnan(t_stat) or math.isnan(p_val):
            return None, None
        return float(t_stat), float(p_val)

    sd_d = math.sqrt(var_d)
    t_stat = mean_d / (sd_d / math.sqrt(n))
    df = n - 1
    x = df / (df + t_stat * t_stat)
    p_val = _betainc(df / 2.0, 0.5, x)
    return float(t_stat), max(0.0, min(1.0, float(p_val)))


# ---------------------------- general utilities ------------------------------

def humanize_id(key: str) -> str:
    """Convert a snake_case or kebab-case identifier into a readable label."""
    text = str(key or "").strip().replace("-", " ").replace("_", " ")
    if not text:
        return ""
    return " ".join(w[:1].upper() + w[1:] for w in text.split())


def clean(v: Any) -> Any:
    """Normalize empty strings / NaN to None."""
    if v is None:
        return None
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    if isinstance(v, str) and v.strip() == "":
        return None
    return v


def to_float(v: Any) -> float | None:
    """Convert numeric values (excluding booleans) to float, or None."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return None if (math.isnan(v) or math.isinf(v)) else float(v)
    if isinstance(v, str):
        s = v.strip()
        if not s:
            return None
        try:
            f = float(s)
            return None if (math.isnan(f) or math.isinf(f)) else f
        except ValueError:
            return None
    return None


def parse_multi_select(value: Any) -> list[str]:
    """Parse a Firestore checkbox_group value (list, JSON string, or pipe-separated)."""
    if value is None or value == "":
        return []
    if isinstance(value, (list, tuple, set)):
        return [str(item).strip() for item in value if clean(item) is not None]
    if isinstance(value, str):
        s = value.strip()
        if not s:
            return []
        if s.startswith("["):
            try:
                parsed = json.loads(s)
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if clean(item) is not None]
            except json.JSONDecodeError:
                pass
        if "|" in s:
            return [item.strip() for item in s.split("|") if item.strip()]
        return [s]
    return [str(value).strip()]


def get_session_id(row: dict[str, Any]) -> str:
    return str(row.get("session_id") or row.get("document_id") or "").strip()


def sortable_session_time(row: dict[str, Any]) -> str:
    for field in ("started_at", "server_timestamp", "completed_at"):
        value = row.get(field)
        if isinstance(value, datetime):
            return value.isoformat()
        if value not in (None, ""):
            return str(value)
    return ""


def parse_iso(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value.strip():
        try:
            dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


# ---------------------------- data loading -----------------------------------

def detect_default_project() -> str | None:
    """Resolve Firebase project ID from env or .firebaserc (ignoring placeholders)."""
    env_proj = os.environ.get("FIREBASE_PROJECT_ID") or os.environ.get("GOOGLE_CLOUD_PROJECT")
    if env_proj and env_proj != "your-firebase-project-id":
        return env_proj
    firebaserc = HERE.parent / ".firebaserc"
    if firebaserc.exists():
        try:
            data = json.loads(firebaserc.read_text(encoding="utf-8"))
            proj = (data.get("projects") or {}).get("default")
            if proj and proj != "your-firebase-project-id":
                return str(proj)
        except (OSError, json.JSONDecodeError):
            pass
    return None


def fetch_firestore(project: str) -> tuple[list[dict], list[dict], list[dict]]:
    """Pull sessions, demographics, and trial_logs collections from Cloud Firestore."""
    try:
        from google.cloud import firestore  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "google-cloud-firestore is required to pull live Firestore data.\n"
            "Install dependencies with: pip install -r analysis/requirements.txt\n"
            "Or pass --input <export.json> to analyze a local JSON export."
        ) from exc

    db = firestore.Client(project=project)

    def read_collection(name: str) -> list[dict[str, Any]]:
        rows = []
        for doc in db.collection(name).stream():
            row: dict[str, Any] = {"document_id": doc.id}
            row.update(doc.to_dict() or {})
            rows.append(row)
        return rows

    return (
        read_collection("sessions"),
        read_collection("demographics"),
        read_collection("trial_logs"),
    )


def load_local_input(input_path: Path) -> tuple[list[dict], list[dict], list[dict]]:
    """Load sessions, demographics, and trial_logs from a local JSON file or directory."""
    if input_path.is_dir():
        def read_json(filename: str) -> list[dict]:
            p = input_path / filename
            if not p.exists():
                return []
            data = json.loads(p.read_text(encoding="utf-8"))
            return data if isinstance(data, list) else []

        return (
            read_json("sessions.json"),
            read_json("demographics.json"),
            read_json("trial_logs.json"),
        )

    if not input_path.exists():
        raise SystemExit(f"Input file not found: {input_path}")

    payload = json.loads(input_path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise SystemExit(
            f"Expected JSON object with 'sessions', 'demographics', 'trial_logs' in {input_path}"
        )
    return (
        list(payload.get("sessions") or []),
        list(payload.get("demographics") or []),
        list(payload.get("trial_logs") or []),
    )


def load_schema(schema_path: Path | None) -> dict[str, Any] | None:
    """Load survey_schema.json if provided or present at the default path."""
    if schema_path is not None:
        if not schema_path.exists():
            raise SystemExit(f"Schema file not found: {schema_path}")
        return json.loads(schema_path.read_text(encoding="utf-8"))
    if DEFAULT_SCHEMA_PATH.exists():
        return json.loads(DEFAULT_SCHEMA_PATH.read_text(encoding="utf-8"))
    return None


# ---------------------- schema parsing & auto-discovery ----------------------

def normalize_schema(
    raw_schema: dict[str, Any] | None,
    trial_logs: list[dict[str, Any]],
    demographics: list[dict[str, Any]],
) -> dict[str, Any]:
    """Merge survey_schema.json (if present) with auto-discovered fields from data."""
    raw = raw_schema or {}
    raw_study = raw.get("study") or {}

    study_meta = {
        "studyId": raw_study.get("studyId") or "study",
        "studyTitle": raw_study.get("studyTitle") or "Study Analysis Report",
        "estimatedDurationMinutes": raw_study.get("estimatedDurationMinutes"),
        "baselineConditionId": raw_study.get("baselineConditionId"),
    }

    # 1. Conditions metadata (id -> {id, label, variant, baseId})
    conditions_by_id: dict[str, dict[str, Any]] = {}
    condition_order_schema: list[str] = []
    for cond in raw.get("conditions") or []:
        cid = str(cond.get("id") or "").strip()
        if not cid:
            continue
        base_id = str(cond.get("baseId") or cid).strip()
        entry = {
            "id": cid,
            "baseId": base_id,
            "label": str(cond.get("label") or humanize_id(base_id)),
            "variant": cond.get("variant"),
        }
        conditions_by_id[cid] = entry
        if base_id not in conditions_by_id:
            conditions_by_id[base_id] = {
                "id": base_id,
                "baseId": base_id,
                "label": str(cond.get("label") or humanize_id(base_id)),
                "variant": cond.get("variant"),
            }
        if base_id not in condition_order_schema:
            condition_order_schema.append(base_id)

    # 2. Variants metadata
    variants_meta: list[dict[str, str]] = []
    for v in raw.get("variants") or []:
        vid = str(v.get("id") or "").strip()
        if vid:
            variants_meta.append({"id": vid, "label": str(v.get("label") or humanize_id(vid))})

    # 3. Trial questions -> likert_scales, categorical_questions, qualitative_fields
    likert_scales: list[dict[str, Any]] = []
    likert_ids: set[str] = set()
    categorical_questions: list[dict[str, Any]] = []
    categorical_ids: set[str] = set()
    qualitative_fields: list[dict[str, Any]] = []
    qualitative_ids: set[str] = set()

    # First consume explicit top-level likertScales if present
    for item in raw.get("likertScales") or []:
        sid = str(item.get("id") or item.get("key") or "").strip()
        if not sid or sid in likert_ids:
            continue
        likert_ids.add(sid)
        likert_scales.append({
            "id": sid,
            "label": str(item.get("label") or item.get("title") or humanize_id(sid)),
            "leftAnchor": str(item.get("leftAnchor") or ""),
            "rightAnchor": str(item.get("rightAnchor") or ""),
            "min": float(item.get("min", 1)),
            "max": float(item.get("max", 5)),
            "step": float(item.get("step", 1)),
            "source": "schema",
        })

    # Then consume trialQuestions
    for q in raw.get("trialQuestions") or []:
        qtype = str(q.get("type") or "").strip()
        qid = str(q.get("id") or q.get("key") or "").strip()
        title = str(q.get("title") or humanize_id(qid))
        description = str(q.get("description") or "")

        if qtype == "likert_group":
            for item in q.get("items") or []:
                sid = str(item.get("id") or item.get("key") or "").strip()
                if not sid or sid in likert_ids:
                    continue
                likert_ids.add(sid)
                likert_scales.append({
                    "id": sid,
                    "label": str(item.get("label") or humanize_id(sid)),
                    "leftAnchor": str(item.get("leftAnchor") or ""),
                    "rightAnchor": str(item.get("rightAnchor") or ""),
                    "min": float(item.get("min", 1)),
                    "max": float(item.get("max", 5)),
                    "step": float(item.get("step", 1)),
                    "source": "schema",
                })
        elif qtype == "likert":
            if qid and qid not in likert_ids:
                likert_ids.add(qid)
                likert_scales.append({
                    "id": qid,
                    "label": title,
                    "leftAnchor": str(q.get("leftAnchor") or ""),
                    "rightAnchor": str(q.get("rightAnchor") or ""),
                    "min": float(q.get("min", 1)),
                    "max": float(q.get("max", 5)),
                    "step": float(q.get("step", 1)),
                    "source": "schema",
                })
        elif qtype in ("checkbox_group", "radio"):
            if qid and qid not in categorical_ids:
                categorical_ids.add(qid)
                options = [
                    {
                        "value": str(opt.get("value", "")),
                        "label": str(opt.get("label") or humanize_id(str(opt.get("value", "")))),
                    }
                    for opt in (q.get("options") or [])
                    if opt.get("value") is not None
                ]
                categorical_questions.append({
                    "id": qid,
                    "type": qtype,
                    "title": title,
                    "description": description,
                    "options": options,
                    "noneOptionValue": q.get("noneOptionValue"),
                    "source": "schema",
                })
        elif qtype in ("text", "textarea"):
            if qid and qid not in qualitative_ids:
                qualitative_ids.add(qid)
                qualitative_fields.append({
                    "id": qid,
                    "type": qtype,
                    "title": title,
                    "label": humanize_id(qid),
                    "source": "schema",
                })

    # 4. Auto-discover any extra fields present in trial_logs
    known_trial_ids = likert_ids | categorical_ids | qualitative_ids | TRIAL_META_KEYS
    extra_trial_keys: list[str] = []
    seen_extra: set[str] = set()
    for row in trial_logs:
        for k in row.keys():
            if k not in known_trial_ids and k not in seen_extra and not k.endswith("_self_describe"):
                seen_extra.add(k)
                extra_trial_keys.append(k)

    for k in sorted(extra_trial_keys):
        non_null = [clean(r.get(k)) for r in trial_logs if clean(r.get(k)) is not None]
        if not non_null:
            continue

        # Check multi-select (lists or JSON array strings)
        if any(isinstance(v, list) for v in non_null) or all(
            isinstance(v, str) and v.strip().startswith("[") for v in non_null
        ):
            opt_vals: list[str] = []
            opt_seen: set[str] = set()
            for v in non_null:
                for item in parse_multi_select(v):
                    if item not in opt_seen:
                        opt_seen.add(item)
                        opt_vals.append(item)
            categorical_ids.add(k)
            categorical_questions.append({
                "id": k,
                "type": "checkbox_group",
                "title": humanize_id(k),
                "description": "Auto-discovered multi-select field from trial_logs.",
                "options": [{"value": ov, "label": humanize_id(ov)} for ov in opt_vals],
                "noneOptionValue": None,
                "source": "auto",
            })
            continue

        # Check numeric scale
        numeric_vals = [to_float(v) for v in non_null]
        if all(nv is not None for nv in numeric_vals):
            nums = [nv for nv in numeric_vals if nv is not None]
            obs_min = min(nums)
            obs_max = max(nums)
            scale_min = 0.0 if obs_min < 1.0 else 1.0
            scale_max = max(5.0, math.ceil(obs_max)) if obs_max <= 5.0 else math.ceil(obs_max)
            likert_ids.add(k)
            likert_scales.append({
                "id": k,
                "label": humanize_id(k),
                "leftAnchor": "",
                "rightAnchor": "",
                "min": scale_min,
                "max": scale_max,
                "step": 1.0,
                "source": "auto",
            })
            continue

        # String field: decide between categorical radio vs qualitative text
        str_vals = [str(v).strip() for v in non_null]
        unique_vals = sorted(set(str_vals))
        max_len = max((len(s) for s in unique_vals), default=0)
        is_low_card_categorical = (
            len(non_null) >= 4
            and 1 <= len(unique_vals) <= 8
            and (len(unique_vals) / len(non_null)) <= 0.5
            and max_len <= 40
        )
        if is_low_card_categorical:
            categorical_ids.add(k)
            categorical_questions.append({
                "id": k,
                "type": "radio",
                "title": humanize_id(k),
                "description": "Auto-discovered categorical field from trial_logs.",
                "options": [{"value": ov, "label": humanize_id(ov)} for ov in unique_vals],
                "noneOptionValue": None,
                "source": "auto",
            })
        else:
            qualitative_ids.add(k)
            qualitative_fields.append({
                "id": k,
                "type": "text",
                "title": humanize_id(k),
                "label": humanize_id(k),
                "source": "auto",
            })

    # 5. Demographic fields (support both demographicQuestions and demographicFields)
    raw_demo_qs = raw.get("demographicQuestions") or raw.get("demographicFields") or []
    demographic_fields: list[dict[str, Any]] = []
    demo_ids: set[str] = set()
    for q in raw_demo_qs:
        qid = str(q.get("id") or q.get("key") or "").strip()
        if not qid or qid in demo_ids:
            continue
        demo_ids.add(qid)
        options = [
            {
                "value": str(opt.get("value", "")),
                "label": str(opt.get("label") or humanize_id(str(opt.get("value", "")))),
            }
            for opt in (q.get("options") or [])
            if opt.get("value") is not None
        ]
        demographic_fields.append({
            "id": qid,
            "type": str(q.get("type") or "text"),
            "label": str(q.get("label") or _strip_question_prefix(str(q.get("title") or humanize_id(qid)))),
            "title": str(q.get("title") or humanize_id(qid)),
            "options": options,
            "selfDescribeValue": q.get("selfDescribeValue") or "self-describe",
            "source": "schema",
        })

    # Auto-discover extra demographic fields
    extra_demo_keys: list[str] = []
    seen_extra_demo: set[str] = set()
    for row in demographics:
        for k in row.keys():
            if (
                k not in demo_ids
                and k not in DEMO_META_KEYS
                and k not in seen_extra_demo
                and not k.endswith("_self_describe")
            ):
                seen_extra_demo.add(k)
                extra_demo_keys.append(k)

    for k in sorted(extra_demo_keys):
        non_null = [clean(r.get(k)) for r in demographics if clean(r.get(k)) is not None]
        if not non_null:
            continue
        qtype = "checkbox_group" if any(isinstance(v, list) for v in non_null) else "text"
        demo_ids.add(k)
        demographic_fields.append({
            "id": k,
            "type": qtype,
            "label": humanize_id(k),
            "title": humanize_id(k),
            "options": [],
            "selfDescribeValue": "self-describe",
            "source": "auto",
        })

    return {
        "study": study_meta,
        "variants": variants_meta,
        "conditions_by_id": conditions_by_id,
        "condition_order_schema": condition_order_schema,
        "likert_scales": likert_scales,
        "categorical_questions": categorical_questions,
        "qualitative_fields": qualitative_fields,
        "demographic_fields": demographic_fields,
    }


def _strip_question_prefix(title: str) -> str:
    """Turn 'D1. Birth Year' or 'Q2. Explanation' into 'Birth Year' / 'Explanation'."""
    parts = title.split(".", 1)
    if len(parts) == 2 and len(parts[0].strip()) <= 4:
        return parts[1].strip()
    return title.strip()


# ------------------------- participant & trial prep --------------------------

def make_participant_numbers(session_rows: list[dict[str, Any]]) -> dict[str, str]:
    """Global P00X numbering over all completed sessions, ordered chronologically."""
    completed = [
        r for r in session_rows
        if str(r.get("status") or "").strip().lower() == "completed"
    ]
    completed.sort(key=lambda r: (sortable_session_time(r), get_session_id(r)))
    return {
        get_session_id(r): f"P{i:03d}"
        for i, r in enumerate(completed, start=1)
        if get_session_id(r)
    }


def dedupe_trials(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep the latest row per (session_id, trial_number)."""
    sorted_rows = sorted(
        rows,
        key=lambda r: (
            get_session_id(r),
            int(r.get("trial_number") or 0),
            str(r.get("server_timestamp") or ""),
            str(r.get("document_id") or ""),
        ),
    )
    unique: dict[tuple[str, Any], dict[str, Any]] = {}
    for r in sorted_rows:
        unique[(get_session_id(r), r.get("trial_number"))] = r
    return list(unique.values())


def resolve_variant_and_condition(
    row: dict[str, Any],
    session_row: dict[str, Any],
    schema: dict[str, Any],
) -> tuple[str, str]:
    """Determine (variant_id, canonical_condition_id) for a trial row."""
    raw_cond = str(row.get("condition_name") or row.get("stimulus_id") or "unknown").strip()
    cond_meta = schema["conditions_by_id"].get(raw_cond)

    # Variant priority: explicit row/session experiment_variant -> schema condition.variant -> prefix -> "default"
    variant = clean(row.get("experiment_variant")) or clean(session_row.get("experiment_variant"))
    if variant is None and cond_meta and cond_meta.get("variant"):
        variant = cond_meta["variant"]

    schema_variant_ids = [v["id"] for v in schema["variants"] if v["id"] != "default"]

    # Check if condition_name uses a known variant prefix (e.g. static_baseline / dynamic_baseline)
    base_cond = cond_meta["baseId"] if cond_meta else raw_cond
    if variant is None and schema_variant_ids:
        for vid in schema_variant_ids:
            prefix = f"{vid}_"
            if raw_cond.startswith(prefix) and raw_cond not in schema["conditions_by_id"]:
                variant = vid
                base_cond = raw_cond[len(prefix):]
                break

    # If schema defines explicit condition IDs with a shared baseId (e.g. static_X / dynamic_X),
    # strip only when baseId differs from id.
    if variant is None:
        variant = schema["variants"][0]["id"] if schema["variants"] else "default"

    return str(variant), str(base_cond)


# ------------------------------ analysis --------------------------------------

def pick_baseline_condition(
    observed_conditions: list[str],
    schema: dict[str, Any],
) -> str | None:
    """Choose the reference/baseline condition for vs-baseline diffs and t-tests."""
    if not observed_conditions:
        return None
    preferred = schema["study"].get("baselineConditionId")
    if preferred and preferred in observed_conditions:
        return preferred
    # Also check baseId of preferred condition
    if preferred and preferred in schema["conditions_by_id"]:
        base_pref = schema["conditions_by_id"][preferred]["baseId"]
        if base_pref in observed_conditions:
            return base_pref
    if "baseline" in observed_conditions:
        return "baseline"
    for cid in schema["condition_order_schema"]:
        if cid in observed_conditions:
            return cid
    return observed_conditions[0]


def order_conditions(
    observed_conditions: set[str],
    baseline_cond: str | None,
    schema: dict[str, Any],
) -> list[str]:
    """Order conditions: baseline first, then schema order, then any extra alphabetically."""
    ordered: list[str] = []
    if baseline_cond and baseline_cond in observed_conditions:
        ordered.append(baseline_cond)
    for cid in schema["condition_order_schema"]:
        if cid in observed_conditions and cid not in ordered:
            ordered.append(cid)
    for cid in sorted(observed_conditions):
        if cid not in ordered:
            ordered.append(cid)
    return ordered


def build_condition_table_and_stats(
    trials: list[dict[str, Any]],
    scales: list[dict[str, Any]],
    condition_order: list[str],
    baseline_cond: str | None,
) -> tuple[list[dict[str, Any]], dict[str, Any], int]:
    """Compute per-condition means, diffs vs. baseline, paired t-tests, and highlights."""
    if not trials or not condition_order:
        return [], {}, 0

    scale_ids = [s["id"] for s in scales]
    # Group values by (condition, scale) and (participant, condition, scale)
    by_cond_scale: dict[tuple[str, str], list[float]] = defaultdict(list)
    by_part_cond_scale: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    participants_by_cond: dict[str, set[str]] = defaultdict(set)

    for row in trials:
        cond = row["_condition"]
        pnum = row["_participant_number"]
        participants_by_cond[cond].add(pnum)
        for sid in scale_ids:
            val = to_float(row.get(sid))
            if val is not None:
                by_cond_scale[(cond, sid)].append(val)
                by_part_cond_scale[(pnum, cond, sid)].append(val)

    # Condition means
    cond_means: dict[tuple[str, str], float | None] = {}
    for cond in condition_order:
        for sid in scale_ids:
            vals = by_cond_scale.get((cond, sid), [])
            cond_means[(cond, sid)] = round(sum(vals) / len(vals), 2) if vals else None

    non_baseline = [c for c in condition_order if c != baseline_cond]
    n_comparisons = max(len(non_baseline), 1) if baseline_cond else 0

    # Participant-level means for paired t-tests
    all_participants = sorted({row["_participant_number"] for row in trials})

    cond_table: list[dict[str, Any]] = []
    for cond in condition_order:
        out_row: dict[str, Any] = {
            "condition": cond,
            "n": len(participants_by_cond.get(cond, set())),
        }
        for sid in scale_ids:
            mean_val = cond_means[(cond, sid)]
            base_val = cond_means.get((baseline_cond, sid)) if baseline_cond else None
            out_row[sid] = mean_val

            if baseline_cond and cond == baseline_cond:
                out_row[f"{sid}_diff"] = 0.0
                out_row[f"{sid}_t"] = None
                out_row[f"{sid}_p"] = None
                out_row[f"{sid}_p_adj"] = None
                out_row[f"{sid}_sig"] = ""
            elif baseline_cond and mean_val is not None and base_val is not None:
                out_row[f"{sid}_diff"] = round(mean_val - base_val, 2)
                xs: list[float] = []
                ys: list[float] = []
                for pnum in all_participants:
                    c_vals = by_part_cond_scale.get((pnum, cond, sid))
                    b_vals = by_part_cond_scale.get((pnum, baseline_cond, sid))
                    if c_vals and b_vals:
                        xs.append(sum(c_vals) / len(c_vals))
                        ys.append(sum(b_vals) / len(b_vals))
                t_stat, p_val = paired_ttest(xs, ys)
                if t_stat is not None and p_val is not None:
                    p_adj = min(p_val * n_comparisons, 1.0)
                    sig = "**" if p_adj < 0.005 else "*" if p_adj < 0.05 else ""
                    out_row[f"{sid}_t"] = round(t_stat, 3)
                    out_row[f"{sid}_p"] = round(p_val, 4)
                    out_row[f"{sid}_p_adj"] = round(p_adj, 4)
                    out_row[f"{sid}_sig"] = sig
                else:
                    out_row[f"{sid}_t"] = None
                    out_row[f"{sid}_p"] = None
                    out_row[f"{sid}_p_adj"] = None
                    out_row[f"{sid}_sig"] = ""
            else:
                out_row[f"{sid}_diff"] = None
                out_row[f"{sid}_t"] = None
                out_row[f"{sid}_p"] = None
                out_row[f"{sid}_p_adj"] = None
                out_row[f"{sid}_sig"] = ""

        cond_table.append(out_row)

    # Highlights (highest and lowest condition per scale)
    highlights: dict[str, Any] = {}
    for sid in scale_ids:
        scored = [
            (cond, cond_means[(cond, sid)])
            for cond in condition_order
            if cond_means[(cond, sid)] is not None
        ]
        if not scored:
            continue
        top_cond, top_val = max(scored, key=lambda pair: pair[1])  # type: ignore[arg-type]
        bot_cond, bot_val = min(scored, key=lambda pair: pair[1])  # type: ignore[arg-type]
        highlights[sid] = {
            "top_condition": top_cond,
            "top_value": top_val,
            "bottom_condition": bot_cond,
            "bottom_value": bot_val,
        }

    return cond_table, highlights, n_comparisons


def build_categorical_tables(
    trials: list[dict[str, Any]],
    categorical_questions: list[dict[str, Any]],
    condition_order: list[str],
) -> dict[str, list[dict[str, Any]]]:
    """Build condition x option share matrices for every checkbox_group / radio trial question."""
    tables: dict[str, list[dict[str, Any]]] = {}
    for q in categorical_questions:
        qid = q["id"]
        qtype = q["type"]
        opt_values = [opt["value"] for opt in q["options"]]

        # Collect any extra observed option values not listed in schema
        extra_opts: list[str] = []
        by_cond_rows: dict[str, list[set[str]]] = defaultdict(list)
        for row in trials:
            cond = row["_condition"]
            raw_val = clean(row.get(qid))
            if qtype == "checkbox_group":
                selected = set(parse_multi_select(raw_val))
            else:
                selected = {str(raw_val).strip()} if raw_val is not None else set()
            by_cond_rows[cond].append(selected)
            for item in selected:
                if item not in opt_values and item not in extra_opts:
                    extra_opts.append(item)

        if extra_opts:
            for ov in sorted(extra_opts):
                opt_values.append(ov)
                q["options"].append({"value": ov, "label": humanize_id(ov)})

        rows_out: list[dict[str, Any]] = []
        for cond in condition_order:
            selections = by_cond_rows.get(cond, [])
            denom = len(selections)
            row_dict: dict[str, Any] = {"condition": cond, "n": denom}
            for ov in opt_values:
                if denom == 0:
                    row_dict[ov] = 0.0
                else:
                    hits = sum(1 for sel in selections if ov in sel)
                    row_dict[ov] = round(hits / denom, 3)
            rows_out.append(row_dict)
        tables[qid] = rows_out
    return tables


def build_trial_timing(
    trials: list[dict[str, Any]],
    latin_idx_by_participant: dict[str, int | None],
) -> dict[str, Any]:
    """Build per-participant trial order and response-time records."""
    by_p: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in trials:
        by_p[row["_participant_number"]].append(row)

    timing: dict[str, Any] = {}
    for pnum, rows in sorted(by_p.items()):
        rows.sort(key=lambda r: int(r.get("trial_number") or 0))
        timing[pnum] = {
            "latin_square_sequence_index": latin_idx_by_participant.get(pnum),
            "trials": [
                {
                    "trial_number": int(r.get("trial_number") or 0),
                    "condition": r["_condition"],
                    "response_time_ms": to_float(r.get("response_time_ms")),
                }
                for r in rows
            ],
        }
    return timing


def build_condition_notes(
    trials: list[dict[str, Any]],
    qualitative_fields: list[dict[str, Any]],
    condition_order: list[str],
) -> dict[str, list[dict[str, Any]]]:
    """Collect qualitative text/textarea responses grouped by condition."""
    notes: dict[str, list[dict[str, Any]]] = {c: [] for c in condition_order}
    if not qualitative_fields:
        return notes

    sorted_trials = sorted(
        trials,
        key=lambda r: (r["_condition"], r["_participant_number"], int(r.get("trial_number") or 0)),
    )
    for row in sorted_trials:
        entry: dict[str, Any] = {
            "participant_number": row["_participant_number"],
            "variant": row["_variant"],
            "fields": {},
        }
        for qf in qualitative_fields:
            val = clean(row.get(qf["id"]))
            entry["fields"][qf["id"]] = str(val) if val is not None else None
        notes.setdefault(row["_condition"], []).append(entry)
    return notes


def format_demographic_record(
    pnum: str,
    demo_row: dict[str, Any] | None,
    demographic_fields: list[dict[str, Any]],
    completed_at: Any,
    study_comments: Any,
) -> dict[str, Any]:
    """Normalize one participant's demographic answers using schema metadata."""
    rec: dict[str, Any] = {
        "participant_number": pnum,
        "completed_at": clean(completed_at),
        "study_comments": clean(study_comments),
        "fields": {},
    }
    if not demo_row:
        return rec

    for field in demographic_fields:
        fid = field["id"]
        ftype = field["type"]
        opt_labels = {opt["value"]: opt["label"] for opt in field.get("options") or []}
        raw_val = clean(demo_row.get(fid))

        if raw_val is None:
            rec["fields"][fid] = None
            continue

        if ftype == "checkbox_group":
            vals = parse_multi_select(raw_val)
            rec["fields"][fid] = ", ".join(opt_labels.get(v, humanize_id(v)) for v in vals) if vals else None
        elif ftype == "radio":
            sval = str(raw_val).strip()
            self_val = field.get("selfDescribeValue") or "self-describe"
            if sval == self_val:
                custom = (
                    clean(demo_row.get(f"{fid}_self_describe"))
                    or clean(demo_row.get(f"{fid.split('_')[0]}_self_describe"))
                )
                rec["fields"][fid] = str(custom) if custom is not None else opt_labels.get(sval, sval)
            else:
                rec["fields"][fid] = opt_labels.get(sval, sval)
        else:
            rec["fields"][fid] = str(raw_val)

    return rec


# ------------------------------ report builder --------------------------------

def build_report_data(
    sessions_raw: list[dict[str, Any]],
    demographics_raw: list[dict[str, Any]],
    trial_logs_raw: list[dict[str, Any]],
    raw_schema: dict[str, Any] | None = None,
    since: datetime | None = None,
    requested_ids: set[str] | None = None,
    source_label: str = "live Firestore query",
) -> dict[str, Any]:
    """Compute the full JSON payload injected into report_template.html."""
    participant_numbers = make_participant_numbers(sessions_raw)
    session_by_id = {get_session_id(r): r for r in sessions_raw if get_session_id(r)}

    completed_ids: set[str] = set()
    for row in sessions_raw:
        if str(row.get("status") or "").strip().lower() != "completed":
            continue
        sid = get_session_id(row)
        if sid not in participant_numbers:
            continue
        if requested_ids is not None:
            if sid in requested_ids:
                completed_ids.add(sid)
        elif since is not None:
            completed_at = parse_iso(row.get("completed_at"))
            if completed_at and completed_at >= since:
                completed_ids.add(sid)
        else:
            completed_ids.add(sid)

    trial_logs = dedupe_trials([r for r in trial_logs_raw if get_session_id(r) in completed_ids])
    demographics = [r for r in demographics_raw if get_session_id(r) in completed_ids]

    schema = normalize_schema(raw_schema, trial_logs, demographics)

    # Determine expected trial count for incomplete-session messaging
    expected_trial_count = len(schema["condition_order_schema"])
    if expected_trial_count == 0 and trial_logs:
        expected_trial_count = len({str(r.get("condition_name") or r.get("stimulus_id") or "") for r in trial_logs})

    incomplete_requested: list[dict[str, Any]] = []
    if requested_ids is not None:
        not_completed = requested_ids - completed_ids
        trials_reached_by_id: dict[str, int] = {}
        for r in trial_logs_raw:
            sid = get_session_id(r)
            if sid in not_completed:
                tn = int(r.get("trial_number") or 0)
                trials_reached_by_id[sid] = max(trials_reached_by_id.get(sid, 0), tn)
        for sid in sorted(not_completed, key=lambda s: sortable_session_time(session_by_id.get(s, {}))):
            srow = session_by_id.get(sid, {})
            reached = trials_reached_by_id.get(sid, 0)
            if reached > 0:
                total_str = f" of {expected_trial_count}" if expected_trial_count else ""
                dropped_at = f"during trial {reached}{total_str}"
            elif clean(srow.get("instructions_duration_ms")) is not None:
                dropped_at = "after instructions, before trial 1"
            elif clean(srow.get("consent_duration_ms")) is not None:
                dropped_at = "during instructions"
            else:
                dropped_at = "during consent"
            incomplete_requested.append({
                "session_id": sid,
                "status": clean(srow.get("status")) or "unknown",
                "started_at": clean(srow.get("started_at")),
                "variant": clean(srow.get("experiment_variant")) or "default",
                "consent_duration_ms": to_float(srow.get("consent_duration_ms")),
                "instructions_duration_ms": to_float(srow.get("instructions_duration_ms")),
                "trials_reached": reached,
                "expected_trials": expected_trial_count or None,
                "dropped_at": dropped_at,
            })

    if not completed_ids and not incomplete_requested:
        if requested_ids is not None:
            scope = f"in {sorted(requested_ids)}"
        elif since is not None:
            scope = f"on/after {since.isoformat()}"
        else:
            scope = "in dataset"
        raise SystemExit(f"No completed sessions found {scope}.")

    # Annotate trials with participant_number, variant, and canonical condition
    enriched_trials: list[dict[str, Any]] = []
    observed_variants: list[str] = []
    for row in trial_logs:
        sid = get_session_id(row)
        pnum = participant_numbers[sid]
        srow = session_by_id.get(sid, {})
        variant_id, cond_id = resolve_variant_and_condition(row, srow, schema)
        enriched = dict(row)
        enriched["_participant_number"] = pnum
        enriched["_variant"] = variant_id
        enriched["_condition"] = cond_id
        enriched_trials.append(enriched)
        if variant_id not in observed_variants:
            observed_variants.append(variant_id)

    # Determine final variant list (schema variants that have data, or all observed variants)
    variant_label_map = {v["id"]: v["label"] for v in schema["variants"]}
    variant_ids: list[str] = []
    for v in schema["variants"]:
        if v["id"] in observed_variants or (len(schema["variants"]) > 1 and not observed_variants):
            variant_ids.append(v["id"])
    for vid in observed_variants:
        if vid not in variant_ids:
            variant_ids.append(vid)
    if not variant_ids:
        variant_ids = [schema["variants"][0]["id"]] if schema["variants"] else ["default"]

    variant_defs = [
        {"id": vid, "label": variant_label_map.get(vid, "All Participants" if vid == "default" else humanize_id(vid))}
        for vid in variant_ids
    ]

    # Per-participant metadata
    demo_by_sid = {get_session_id(r): r for r in demographics if get_session_id(r)}
    latin_idx_by_p: dict[str, int | None] = {}
    demo_by_p: dict[str, dict[str, Any]] = {}
    for sid in completed_ids:
        pnum = participant_numbers[sid]
        srow = session_by_id.get(sid, {})
        idx = to_float(srow.get("latin_square_sequence_index"))
        latin_idx_by_p[pnum] = int(idx) if idx is not None else None
        demo_by_p[pnum] = format_demographic_record(
            pnum=pnum,
            demo_row=demo_by_sid.get(sid),
            demographic_fields=schema["demographic_fields"],
            completed_at=srow.get("completed_at"),
            study_comments=srow.get("study_comments"),
        )

    # Build per-variant sections
    variants_out: dict[str, Any] = {}
    all_observed_conditions: set[str] = {r["_condition"] for r in enriched_trials}
    global_baseline = pick_baseline_condition(
        order_conditions(all_observed_conditions, None, schema), schema
    )
    global_condition_order = order_conditions(all_observed_conditions, global_baseline, schema)

    for vid in variant_ids:
        v_trials = [r for r in enriched_trials if r["_variant"] == vid]
        v_participants = sorted({r["_participant_number"] for r in v_trials})
        v_obs_conds = {r["_condition"] for r in v_trials}
        v_baseline = pick_baseline_condition(
            order_conditions(v_obs_conds, None, schema), schema
        )
        v_cond_order = order_conditions(v_obs_conds, v_baseline, schema)

        cond_table, highlights, n_comparisons = build_condition_table_and_stats(
            v_trials, schema["likert_scales"], v_cond_order, v_baseline
        )
        cat_tables = build_categorical_tables(
            v_trials, schema["categorical_questions"], v_cond_order
        )
        v_demos = [demo_by_p[p] for p in v_participants if p in demo_by_p]
        v_comments = [
            {"participant_number": d["participant_number"], "comment": d["study_comments"]}
            for d in v_demos
            if d.get("study_comments")
        ]

        variants_out[vid] = {
            "n_participants": len(v_participants),
            "participants": v_participants,
            "baseline_condition": v_baseline,
            "n_comparisons": n_comparisons,
            "condition_table": cond_table,
            "highlights": highlights,
            "categorical_tables": cat_tables,
            "demographics": v_demos,
            "trial_timing": build_trial_timing(v_trials, latin_idx_by_p),
            "condition_notes": build_condition_notes(v_trials, schema["qualitative_fields"], v_cond_order),
            "study_comments": v_comments,
        }

    # Condition labels lookup
    condition_labels = {
        cid: (
            schema["conditions_by_id"][cid]["label"]
            if cid in schema["conditions_by_id"]
            else humanize_id(cid)
        )
        for cid in global_condition_order
    }

    generated_at = datetime.now(timezone.utc)
    if since is not None:
        cutoff_label = (
            since.strftime("%b %-d, %Y")
            if since.hour == 0 and since.minute == 0
            else since.strftime("%b %-d, %Y %H:%M UTC")
        )
        eyebrow_scope = f"completed on/after {cutoff_label}"
        lede_scope = f"completed <b>on or after {cutoff_label}</b>"
        footer_scope = (
            f'filtered to sessions with <code>status = completed</code> and '
            f'<code>completed_at &ge; {since.strftime("%Y-%m-%dT%H:%M:%SZ")}</code>'
        )
    elif requested_ids is not None:
        n_req = len(requested_ids)
        eyebrow_scope = f"{n_req} selected session{'s' if n_req != 1 else ''}"
        lede_scope = (
            f"hand-picked from <b>{n_req}</b> selected session ID{'s' if n_req != 1 else ''} "
            f"(the completed ones)"
        )
        footer_scope = (
            f"filtered to a hand-picked list of {n_req} session ID{'s' if n_req != 1 else ''}, "
            f"keeping only those with <code>status = completed</code>"
        )
    else:
        eyebrow_scope = "all completed sessions"
        lede_scope = "across <b>all completed sessions</b>"
        footer_scope = "including all sessions with <code>status = completed</code>"

    return {
        "study": schema["study"],
        "n_participants": len(completed_ids),
        "n_conditions": len(global_condition_order),
        "condition_order": global_condition_order,
        "condition_labels": condition_labels,
        "baseline_condition": global_baseline,
        "scales": schema["likert_scales"],
        "categorical_questions": schema["categorical_questions"],
        "qualitative_fields": schema["qualitative_fields"],
        "demographic_fields": schema["demographic_fields"],
        "has_demographics": bool(demographics and schema["demographic_fields"]),
        "variant_defs": variant_defs,
        "variants": variants_out,
        "eyebrow_scope": eyebrow_scope,
        "lede_scope": lede_scope,
        "footer_scope": footer_scope,
        "source_label": source_label,
        "generated_at_label": generated_at.strftime("%b %-d, %Y %H:%M UTC"),
        "incomplete_requested": incomplete_requested,
    }


def render_html(report_data: dict[str, Any], template_path: Path = TEMPLATE_PATH) -> str:
    """Inject report_data JSON safely into report_template.html."""
    template = template_path.read_text(encoding="utf-8")
    if "__DATA_JSON__" not in template:
        raise SystemExit(f"Template at {template_path} is missing the __DATA_JSON__ placeholder.")
    # Escape '</' so participant free-text containing '</script>' cannot break the script tag.
    safe_json = json.dumps(report_data, ensure_ascii=False).replace("</", "<\\/")
    return template.replace("__DATA_JSON__", safe_json)


# --------------------------------- CLI ----------------------------------------

def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    p.add_argument(
        "--schema",
        default=None,
        help="Path to survey_schema.json (default: analysis/survey_schema.json if present; "
             "otherwise auto-discovers fields directly from the data).",
    )
    p.add_argument(
        "--input",
        default=None,
        help="Path to a local JSON export file ({sessions, demographics, trial_logs}) or "
             "directory containing sessions.json, demographics.json, trial_logs.json. "
             "When omitted, pulls live data from Cloud Firestore.",
    )
    p.add_argument(
        "--project",
        default=None,
        help="Google Cloud / Firebase project ID for live Firestore queries "
             "(defaults to FIREBASE_PROJECT_ID env var or .firebaserc).",
    )
    p.add_argument(
        "--since",
        default=None,
        help="UTC cutoff date/time, e.g. 2026-09-17 or 2026-09-17T04:00:00Z. "
             "Includes sessions with completed_at on or after this instant.",
    )
    p.add_argument(
        "--session-ids",
        default=None,
        help="Comma-separated list of specific session_id values to include.",
    )
    p.add_argument(
        "--all",
        action="store_true",
        help="Include all completed sessions (default when --input is used without --since/--session-ids).",
    )
    p.add_argument(
        "--out",
        default=None,
        help="Output HTML path (default: auto-generated in analysis/).",
    )
    args = p.parse_args(argv)

    filter_count = sum(bool(x) for x in (args.since, args.session_ids, args.all))
    if filter_count > 1:
        p.error("pass at most one of --since, --session-ids, or --all")
    if filter_count == 0:
        if args.input:
            args.all = True
        else:
            p.error("pass one of --since, --session-ids, or --all")
    return args


def main(argv: list[str] | None = None) -> Path:
    args = parse_args(argv)

    cutoff: datetime | None = None
    requested_ids: set[str] | None = None
    if args.since:
        cutoff = parse_iso(args.since)
        if cutoff is None:
            raise SystemExit(f"Could not parse --since value: {args.since!r}")
        cutoff = cutoff.astimezone(timezone.utc)
    elif args.session_ids:
        requested_ids = {s.strip() for s in args.session_ids.split(",") if s.strip()}

    schema_path = Path(args.schema) if args.schema else None
    raw_schema = load_schema(schema_path)
    if raw_schema is not None:
        used_schema = schema_path or DEFAULT_SCHEMA_PATH
        print(f"Loaded survey schema from {used_schema}")
    else:
        print("No survey_schema.json found — auto-discovering questions and conditions from data.")

    if args.input:
        input_path = Path(args.input)
        print(f"Loading local data from {input_path}...")
        sessions_raw, demographics_raw, trial_logs_raw = load_local_input(input_path)
        source_label = f"local export ({input_path.name})"
    else:
        project = args.project or detect_default_project()
        if not project:
            raise SystemExit(
                "No Firebase project ID specified. Pass --project <your-firebase-project-id>, "
                "set FIREBASE_PROJECT_ID, configure .firebaserc, or pass --input <export.json>."
            )
        print(f"Pulling Firestore data for project '{project}'...")
        sessions_raw, demographics_raw, trial_logs_raw = fetch_firestore(project)
        source_label = f"live Firestore query ({project})"

    print(
        f"  sessions={len(sessions_raw)} demographics={len(demographics_raw)} "
        f"trial_logs={len(trial_logs_raw)}"
    )

    report_data = build_report_data(
        sessions_raw=sessions_raw,
        demographics_raw=demographics_raw,
        trial_logs_raw=trial_logs_raw,
        raw_schema=raw_schema,
        since=cutoff,
        requested_ids=requested_ids,
        source_label=source_label,
    )

    html = render_html(report_data)

    generated_at = datetime.now(timezone.utc)
    if cutoff is not None:
        default_name = f"report_{cutoff.strftime('%Y%m%d_%H%M')}.html"
    elif requested_ids is not None:
        default_name = f"report_selected_{generated_at.strftime('%Y%m%d_%H%M')}.html"
    else:
        default_name = f"report_all_{generated_at.strftime('%Y%m%d_%H%M')}.html"

    out_path = Path(args.out) if args.out else (HERE / default_name)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")

    variant_summary = ", ".join(
        f"{vd['id']}={report_data['variants'][vd['id']]['n_participants']}"
        for vd in report_data["variant_defs"]
    )
    print(f"\nWrote {out_path}")
    print(
        f"  participants: {report_data['n_participants']} ({variant_summary}) | "
        f"conditions: {report_data['n_conditions']} | "
        f"scales: {len(report_data['scales'])} | "
        f"categorical: {len(report_data['categorical_questions'])} | "
        f"qualitative: {len(report_data['qualitative_fields'])}"
    )
    print("Open the file directly in a browser -- it is fully self-contained.")
    return out_path


if __name__ == "__main__":
    main()
