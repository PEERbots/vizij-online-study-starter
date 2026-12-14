# Prolific Setup & Participant Flow Guide

This template is pre-wired for [Prolific](https://www.prolific.com/) recruitment, including automatic URL parameter capture, completion redirects, failed/disqualified redirects, pilot testing mode, and lightweight bot-detection checks.

---

## 1. Study URL Template in Prolific

In your Prolific study setup under **Data collection → What is the URL of your study?**, enter your deployed Firebase Hosting URL with Prolific's query parameter placeholders:

```text
https://YOUR-FIREBASE-PROJECT-ID.web.app/?PROLIFIC_PID={{%PROLIFIC_PID%}}&STUDY_ID={{%STUDY_ID%}}&SESSION_ID={{%SESSION_ID%}}
```

### How Parameters Are Handled

- `PROLIFIC_PID`, `STUDY_ID`, and `SESSION_ID` are read automatically by [`src/hooks/useProlificParams.ts`](../src/hooks/useProlificParams.ts) (case-insensitive fallbacks like `prolific_pid` and `participant_id` are also accepted).
- All three parameters are preserved in the browser URL as the participant moves through `?step=welcome`, `?step=consent`, `?step=demographics`, `?step=instructions`, `?step=trial&trial=1`, `?step=comments`, and `?step=complete`.
- Progress is persisted in `localStorage` (`vizij_experiment_session`), so refreshing the page restores the participant's exact step, condition order, and previously entered answers without losing their Prolific ID.

---

## 2. Completion & Disqualification Codes

Configure your Prolific codes in `.env` (for local testing) and in GitHub Actions **Variables** or **Secrets** (for deployed builds):

```env
# Standard completion code shown on the final debrief screen
VITE_PROLIFIC_COMPLETION_CODE=C1234567

# Optional completion code for participants who fail bot/attention checks
VITE_PROLIFIC_FAILED_COMPLETION_CODE=CFAIL123
```

### Where Codes Are Used

- **Successful completion:** On the final debrief screen, clicking the return button redirects the participant to:
  ```text
  https://app.prolific.com/submissions/complete?cc=<VITE_PROLIFIC_COMPLETION_CODE>
  ```
- **Failed / disqualified session:** If a participant triggers a bot-detection or attention-check trap, their session is logged with `status: "disqualified"` and a `disqualification_reason`, and they are routed to `?step=failed`. Clicking the return button redirects them to:
  - `https://app.prolific.com/submissions/complete?cc=<VITE_PROLIFIC_FAILED_COMPLETION_CODE>` if `VITE_PROLIFIC_FAILED_COMPLETION_CODE` is set, or
  - `https://app.prolific.com/` if it is left blank.

In Prolific's **Study completion** settings, configure your main completion code to match `VITE_PROLIFIC_COMPLETION_CODE`, and optionally add a custom screening/attention-check code matching `VITE_PROLIFIC_FAILED_COMPLETION_CODE`.

---

## 3. Running in Local, Pilot, and Prolific Modes

The app automatically detects which mode it is running in based on the URL and hostname:

| Mode | How to Trigger | Behavior |
| :--- | :--- | :--- |
| **Prolific** | URL includes `PROLIFIC_PID`, `STUDY_ID`, or `SESSION_ID` | Production participant experience. Records `session_type: "prolific"` in Firestore. |
| **Pilot** | Deployed URL without Prolific params, or any URL with `?pilot=true` (optional `&PILOT_ID=alice`) | Shows a pilot banner on the welcome screen where testers can enter a custom Pilot ID and open the Admin Preview (`?preview=true`). Records `session_type: "pilot"` so pilot rows are easy to filter out during analysis. |
| **Local** | Running on `localhost` or `127.0.0.1` without Prolific params | Defaults to `LOCAL_DEV_PARTICIPANT` (`session_type: "local"`). Ideal for development and dry runs. |

### Testing the Full Prolific Flow Locally

Before launching on Prolific, test the exact participant flow locally with fake query parameters:

```text
http://localhost:5173/?PROLIFIC_PID=TEST_P01&STUDY_ID=TEST_STUDY&SESSION_ID=TEST_S01
```

To reset your local session and start fresh, clear site data in DevTools (`localStorage.removeItem('vizij_experiment_session')`) or open an incognito window.

---

## 4. Bot-Detection & Quality Controls

When `STUDY_STEPS.enableBotDetection` is `true` in `src/config/conditionConfig.ts`, the study runs three non-intrusive checks:

1. **Consent Honeypot Field:** A visually hidden, screen-reader-hidden (`aria-hidden="true"`, `tabIndex={-1}`) input on the consent step. Automated scripts that fill all inputs trigger `disqualification_reason: "honeypot_triggered"`.
2. **Mouse / Pointer Telemetry:** Tracks basic pointer movement during the consent step to flag headless automation that clicks submit with zero human pointer activity (`disqualification_reason: "suspicious_mouse_telemetry"`).
3. **AI Prompt-Injection Trap (Demographics):** A hidden prompt-injection trap field on the demographics step that catches LLM-based browser agents (`disqualification_reason: "ai_prompt_injection_trap_failed"`).

> **Accessibility & IRB note:** Ensure any screening or bot-detection behavior aligns with your IRB protocol and Prolific's [attention check policy](https://researcher-help.prolific.com/en/article/fb63bb). Set `STUDY_STEPS.enableBotDetection: false` in `src/config/conditionConfig.ts` to disable these checks.
