# Demographic Questions (Reference)

> **Note:** The live demographic questionnaire rendered by the app is defined in `src/config/surveyConfig.ts` (`DEMOGRAPHIC_QUESTIONS`). Edit that file to add, remove, or reorder questions — this document is a human-readable reference for IRB submissions and study protocols.

- **D1. Birth Year:** What year were you born in? (YYYY) *(includes "Prefer not to answer")*
- **D2. Gender:** Woman / Man / Non-binary / Prefer to self-describe / Prefer not to answer
- **D3. Race / Ethnicity:** Single-choice list with self-describe & prefer not to answer
- **D4. Education Level:** Highest level of education completed
- **D5. Prior Robot Experience:** Multi-select checklist of prior experience with robots
- **Attention Check (optional):** Controlled by `STUDY_STEPS.enableBotDetection` in `src/config/conditionConfig.ts`
