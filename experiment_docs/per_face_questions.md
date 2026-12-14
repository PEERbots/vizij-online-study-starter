# Per-Trial Evaluation Questions (Reference)

> **Note:** The live per-trial questionnaire rendered by the app is defined in `src/config/surveyConfig.ts` (`TRIAL_QUESTIONS` and `LIKERT_QUESTIONS`). Edit that file to customize your scales and questions — this document is a human-readable reference for IRB submissions and study protocols.

The following example questions are repeated for each stimulus condition in `src/config/conditionConfig.ts`:

- **Q1. Rating Scales (1–5 Likert group, randomized order):**
  - Human Likeness (Machinelike – Humanlike)
  - Friendliness (Unfriendly – Friendly)
  - Intelligence (Unintelligent – Intelligent)
  - Trustworthiness (Untrustworthy – Trustworthy)
  - Age Impression (Childlike – Mature)
  - Gender Impression (Masculine – Feminine)
  - Overall Likeability (Dislike – Like)
- **Q2. Explanation (Textarea):** Brief open-ended explanation of the ratings above
- **Q3. Robot Name (Short Text):** A short name for the robot
- **Q4. Job or Role Suitability (Checkbox group):** Multi-select list of suitable roles with exclusive "None of the above"
