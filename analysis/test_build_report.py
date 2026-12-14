#!/usr/bin/env python3
"""Unit and end-to-end tests for analysis/build_report.py."""
from __future__ import annotations

import json
import re
import tempfile
import unittest
from pathlib import Path

import sys

ANALYSIS_DIR = Path(__file__).resolve().parent
if str(ANALYSIS_DIR) not in sys.path:
    sys.path.insert(0, str(ANALYSIS_DIR))

import build_report  # noqa: E402


CUSTOM_SCHEMA = {
    "schemaVersion": 1,
    "study": {
        "studyId": "custom_robot_voice_study",
        "studyTitle": "Custom 3-Condition Expressiveness Study",
        "estimatedDurationMinutes": 12,
        "baselineConditionId": "neutral_face",
    },
    "variants": [{"id": "default", "label": "All Participants"}],
    "conditions": [
        {
            "id": "neutral_face",
            "label": "Neutral Face",
            "glbUrl": "/faces/face_baseline.glb",
            "animated": False,
            "defaultAnimationId": None,
        },
        {
            "id": "warm_smile",
            "label": "Warm Smile",
            "glbUrl": "/faces/face_animation.glb",
            "animated": True,
            "defaultAnimationId": "face1",
        },
        {
            "id": "curious_brow",
            "label": "Curious Brow",
            "glbUrl": "/faces/face_animation.glb",
            "animated": True,
            "defaultAnimationId": "face1",
        },
    ],
    "likertScales": [
        {
            "id": "warmth",
            "label": "Perceived Warmth",
            "leftAnchor": "Cold",
            "rightAnchor": "Warm",
            "min": 1,
            "max": 7,
            "step": 1,
            "groupId": "custom_ratings",
        },
        {
            "id": "competence",
            "label": "Perceived Competence",
            "leftAnchor": "Incapable",
            "rightAnchor": "Capable",
            "min": 1,
            "max": 7,
            "step": 1,
            "groupId": "custom_ratings",
        },
    ],
    "trialQuestions": [
        {
            "id": "custom_ratings",
            "type": "likert_group",
            "title": "Q1. Rate this robot:",
            "items": [
                {"id": "warmth", "leftAnchor": "Cold", "rightAnchor": "Warm", "min": 1, "max": 7},
                {"id": "competence", "leftAnchor": "Incapable", "rightAnchor": "Capable", "min": 1, "max": 7},
            ],
        },
        {
            "id": "preferred_context",
            "type": "checkbox_group",
            "title": "Q2. Preferred Contexts",
            "description": "Where would you interact with this robot?",
            "noneOptionValue": "none",
            "options": [
                {"value": "classroom", "label": "Classroom"},
                {"value": "hospital", "label": "Hospital"},
                {"value": "living_room", "label": "Living Room"},
            ],
        },
        {
            "id": "primary_mood",
            "type": "radio",
            "title": "Q3. Primary Mood",
            "options": [
                {"value": "calm", "label": "Calm"},
                {"value": "cheerful", "label": "Cheerful"},
                {"value": "inquisitive", "label": "Inquisitive"},
            ],
        },
        {
            "id": "first_impression",
            "type": "textarea",
            "title": "Q4. First Impression",
        },
    ],
    "demographicQuestions": [
        {
            "id": "age_bracket",
            "type": "radio",
            "title": "D1. Age Bracket",
            "options": [
                {"value": "18-29", "label": "18–29"},
                {"value": "30-49", "label": "30–49"},
                {"value": "self-describe", "label": "Self-describe"},
            ],
            "allowSelfDescribe": True,
            "selfDescribeValue": "self-describe",
        },
        {
            "id": "prior_tools",
            "type": "checkbox_group",
            "title": "D2. Prior Tech Experience",
            "options": [
                {"value": "voice_assistant", "label": "Voice Assistant"},
                {"value": "social_robot", "label": "Social Robot"},
            ],
        },
    ],
}


def make_custom_fixture() -> dict:
    """Create a realistic 3-participant, 3-condition Firestore-shaped fixture."""
    sessions = [
        {
            "session_id": "sess_01",
            "status": "completed",
            "started_at": "2026-10-01T10:00:00Z",
            "completed_at": "2026-10-01T10:12:00Z",
            "latin_square_sequence_index": 0,
            "study_comments": "Very smooth interface!",
        },
        {
            "session_id": "sess_02",
            "status": "completed",
            "started_at": "2026-10-01T11:00:00Z",
            "completed_at": "2026-10-01T11:10:00Z",
            "latin_square_sequence_index": 1,
            "study_comments": "",
        },
        {
            "session_id": "sess_03",
            "status": "completed",
            "started_at": "2026-10-01T12:00:00Z",
            "completed_at": "2026-10-01T12:15:00Z",
            "latin_square_sequence_index": 2,
            "study_comments": "Loved the animated eyebrow.",
        },
        {
            "session_id": "sess_incomplete",
            "status": "started",
            "started_at": "2026-10-01T12:30:00Z",
            "consent_duration_ms": 15000,
            "instructions_duration_ms": 12000,
        },
    ]

    demographics = [
        {
            "session_id": "sess_01",
            "age_bracket": "18-29",
            "prior_tools": ["voice_assistant"],
        },
        {
            "session_id": "sess_02",
            "age_bracket": "self-describe",
            "age_bracket_self_describe": "55 years old",
            "prior_tools": ["voice_assistant", "social_robot"],
        },
        {
            "session_id": "sess_03",
            "age_bracket": "30-49",
            "prior_tools": ["social_robot"],
        },
    ]

    trial_logs = [
        # sess_01
        {
            "session_id": "sess_01",
            "trial_number": 1,
            "condition_name": "neutral_face",
            "warmth": 3,
            "competence": 5,
            "preferred_context": ["hospital"],
            "primary_mood": "calm",
            "first_impression": "Calm and steady.",
            "response_time_ms": 14000,
        },
        {
            "session_id": "sess_01",
            "trial_number": 2,
            "condition_name": "warm_smile",
            "warmth": 6,
            "competence": 5,
            "preferred_context": ["classroom", "living_room"],
            "primary_mood": "cheerful",
            "first_impression": "Friendly smile </script><script>alert(1)</script>",
            "response_time_ms": 12500,
        },
        {
            "session_id": "sess_01",
            "trial_number": 3,
            "condition_name": "curious_brow",
            "warmth": 5,
            "competence": 6,
            "preferred_context": ["classroom"],
            "primary_mood": "inquisitive",
            "first_impression": "Looks attentive.",
            "response_time_ms": 11000,
        },
        # sess_02
        {
            "session_id": "sess_02",
            "trial_number": 1,
            "condition_name": "warm_smile",
            "warmth": 7,
            "competence": 6,
            "preferred_context": ["living_room"],
            "primary_mood": "cheerful",
            "first_impression": "Very welcoming.",
            "response_time_ms": 9800,
        },
        {
            "session_id": "sess_02",
            "trial_number": 2,
            "condition_name": "curious_brow",
            "warmth": 4,
            "competence": 7,
            "preferred_context": ["hospital", "classroom"],
            "primary_mood": "inquisitive",
            "first_impression": "Thoughtful expression.",
            "response_time_ms": 10200,
        },
        {
            "session_id": "sess_02",
            "trial_number": 3,
            "condition_name": "neutral_face",
            "warmth": 2,
            "competence": 4,
            "preferred_context": ["hospital"],
            "primary_mood": "calm",
            "first_impression": "Plain but clear.",
            "response_time_ms": 13100,
        },
        # sess_03
        {
            "session_id": "sess_03",
            "trial_number": 1,
            "condition_name": "curious_brow",
            "warmth": 5,
            "competence": 7,
            "preferred_context": ["classroom"],
            "primary_mood": "inquisitive",
            "first_impression": "Engaged.",
            "response_time_ms": 15000,
        },
        {
            "session_id": "sess_03",
            "trial_number": 2,
            "condition_name": "neutral_face",
            "warmth": 3,
            "competence": 5,
            "preferred_context": ["hospital"],
            "primary_mood": "calm",
            "first_impression": "Baseline look.",
            "response_time_ms": 11500,
        },
        {
            "session_id": "sess_03",
            "trial_number": 3,
            "condition_name": "warm_smile",
            "warmth": 6,
            "competence": 5,
            "preferred_context": ["classroom", "living_room"],
            "primary_mood": "cheerful",
            "first_impression": "Approachable.",
            "response_time_ms": 10900,
        },
        # incomplete session trial 1
        {
            "session_id": "sess_incomplete",
            "trial_number": 1,
            "condition_name": "neutral_face",
            "warmth": 4,
            "competence": 4,
            "response_time_ms": 8000,
        },
    ]

    return {
        "sessions": sessions,
        "demographics": demographics,
        "trial_logs": trial_logs,
    }


def extract_embedded_json(html: str) -> dict:
    match = re.search(
        r'<script id="report-data" type="application/json">\s*(.*?)\s*</script>',
        html,
        re.DOTALL,
    )
    assert match is not None, "report-data script block missing"
    raw = match.group(1).replace("<\\/", "</")
    return json.loads(raw)


class BuildReportTests(unittest.TestCase):
    def test_custom_3_condition_schema_end_to_end(self):
        fixture = make_custom_fixture()
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            fixture_path = tmp_dir / "export.json"
            schema_path = tmp_dir / "survey_schema.json"
            out_path = tmp_dir / "custom_report.html"

            fixture_path.write_text(json.dumps(fixture), encoding="utf-8")
            schema_path.write_text(json.dumps(CUSTOM_SCHEMA), encoding="utf-8")

            produced = build_report.main([
                "--input", str(fixture_path),
                "--schema", str(schema_path),
                "--out", str(out_path),
            ])
            self.assertEqual(produced, out_path)
            self.assertTrue(out_path.exists())

            html = out_path.read_text(encoding="utf-8")
            self.assertGreater(len(html), 5000)
            self.assertIn("<!DOCTYPE html>", html)
            self.assertNotIn("__DATA_JSON__", html)
            # Ensure raw </script> from participant text was escaped
            self.assertNotIn("</script><script>alert(1)</script>", html)

            data = extract_embedded_json(html)
            self.assertEqual(data["study"]["studyTitle"], "Custom 3-Condition Expressiveness Study")
            self.assertEqual(data["n_participants"], 3)
            self.assertEqual(data["n_conditions"], 3)
            self.assertEqual(data["condition_order"], ["neutral_face", "warm_smile", "curious_brow"])
            self.assertEqual(data["baseline_condition"], "neutral_face")

            # Verify Likert scale math & paired t-test
            v = data["variants"]["default"]
            by_cond = {r["condition"]: r for r in v["condition_table"]}
            self.assertAlmostEqual(by_cond["neutral_face"]["warmth"], 2.67, places=2)
            self.assertAlmostEqual(by_cond["warm_smile"]["warmth"], 6.33, places=2)
            self.assertAlmostEqual(by_cond["warm_smile"]["warmth_diff"], 3.66, places=2)
            self.assertIsNotNone(by_cond["warm_smile"]["warmth_t"])
            self.assertIsNotNone(by_cond["warm_smile"]["warmth_p"])
            self.assertIsNotNone(by_cond["warm_smile"]["warmth_p_adj"])
            self.assertLess(by_cond["warm_smile"]["warmth_p"], 0.05)
            self.assertAlmostEqual(
                by_cond["warm_smile"]["warmth_p_adj"],
                min(1.0, by_cond["warm_smile"]["warmth_p"] * 2),
                places=3,
            )

            # Verify categorical heatmaps (both checkbox_group and radio)
            cat_ids = [q["id"] for q in data["categorical_questions"]]
            self.assertEqual(cat_ids, ["preferred_context", "primary_mood"])
            ctx_rows = {r["condition"]: r for r in v["categorical_tables"]["preferred_context"]}
            self.assertAlmostEqual(ctx_rows["neutral_face"]["hospital"], 1.0, places=3)
            self.assertAlmostEqual(ctx_rows["warm_smile"]["living_room"], 1.0, places=3)

            # Verify self-describe demographic resolution
            demo_by_p = {d["participant_number"]: d for d in v["demographics"]}
            self.assertEqual(demo_by_p["P002"]["fields"]["age_bracket"], "55 years old")
            self.assertEqual(demo_by_p["P001"]["fields"]["prior_tools"], "Voice Assistant")

            # Verify qualitative notes & study comments
            self.assertEqual([f["id"] for f in data["qualitative_fields"]], ["first_impression"])
            self.assertEqual(len(v["study_comments"]), 2)

    def test_auto_discovery_without_schema(self):
        fixture = make_custom_fixture()
        report_data = build_report.build_report_data(
            sessions_raw=fixture["sessions"],
            demographics_raw=fixture["demographics"],
            trial_logs_raw=fixture["trial_logs"],
            raw_schema=None,
            source_label="synthetic fixture",
        )
        html = build_report.render_html(report_data)
        self.assertGreater(len(html), 5000)

        scale_ids = [s["id"] for s in report_data["scales"]]
        self.assertIn("warmth", scale_ids)
        self.assertIn("competence", scale_ids)

        cat_ids = [q["id"] for q in report_data["categorical_questions"]]
        self.assertIn("preferred_context", cat_ids)
        self.assertIn("primary_mood", cat_ids)

        qual_ids = [q["id"] for q in report_data["qualitative_fields"]]
        self.assertIn("first_impression", qual_ids)

        demo_ids = [d["id"] for d in report_data["demographic_fields"]]
        self.assertIn("age_bracket", demo_ids)
        self.assertIn("prior_tools", demo_ids)

    def test_extra_fields_auto_discovered_alongside_schema(self):
        fixture = make_custom_fixture()
        for idx, t in enumerate(fixture["trial_logs"]):
            t["uncanny_score"] = (idx % 5) + 1
            t["extra_note"] = f"Unique participant observation #{idx + 1}"
        report_data = build_report.build_report_data(
            sessions_raw=fixture["sessions"],
            demographics_raw=fixture["demographics"],
            trial_logs_raw=fixture["trial_logs"],
            raw_schema=CUSTOM_SCHEMA,
        )
        scale_ids = [s["id"] for s in report_data["scales"]]
        self.assertIn("uncanny_score", scale_ids)
        qual_ids = [q["id"] for q in report_data["qualitative_fields"]]
        self.assertIn("extra_note", qual_ids)

    def test_session_ids_includes_incomplete_with_dynamic_trial_count(self):
        fixture = make_custom_fixture()
        report_data = build_report.build_report_data(
            sessions_raw=fixture["sessions"],
            demographics_raw=fixture["demographics"],
            trial_logs_raw=fixture["trial_logs"],
            raw_schema=CUSTOM_SCHEMA,
            requested_ids={"sess_01", "sess_incomplete"},
        )
        self.assertEqual(report_data["n_participants"], 1)
        self.assertEqual(len(report_data["incomplete_requested"]), 1)
        inc = report_data["incomplete_requested"][0]
        self.assertEqual(inc["session_id"], "sess_incomplete")
        self.assertEqual(inc["expected_trials"], 3)
        self.assertEqual(inc["dropped_at"], "during trial 1 of 3")

    def test_multi_variant_support(self):
        fixture = make_custom_fixture()
        fixture["sessions"][0]["experiment_variant"] = "static"
        fixture["sessions"][1]["experiment_variant"] = "dynamic"
        fixture["sessions"][2]["experiment_variant"] = "dynamic"
        schema = dict(CUSTOM_SCHEMA)
        schema["variants"] = [
            {"id": "static", "label": "Static"},
            {"id": "dynamic", "label": "Dynamic"},
        ]
        report_data = build_report.build_report_data(
            sessions_raw=fixture["sessions"],
            demographics_raw=fixture["demographics"],
            trial_logs_raw=fixture["trial_logs"],
            raw_schema=schema,
        )
        self.assertEqual([v["id"] for v in report_data["variant_defs"]], ["static", "dynamic"])
        self.assertEqual(report_data["variants"]["static"]["n_participants"], 1)
        self.assertEqual(report_data["variants"]["dynamic"]["n_participants"], 2)


if __name__ == "__main__":
    unittest.main()
