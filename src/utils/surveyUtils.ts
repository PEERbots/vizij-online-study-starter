// src/utils/surveyUtils.ts
import type { SurveyQuestionConfig } from '../types/survey';
import { shuffleTrials } from './experimentalDesign';

/**
 * Initializes empty/default state dictionary for a list of survey questions.
 */
export function getInitialSurveyValues(questions: SurveyQuestionConfig[]): Record<string, any> {
  const values: Record<string, any> = {};
  for (const q of questions) {
    if (q.type === 'likert_group') {
      for (const item of q.items) {
        const itemId = item.id || item.key!;
        values[itemId] = null;
      }
      continue;
    }

    const fieldId = q.id || q.key!;
    if (q.type === 'checkbox_group') {
      values[fieldId] = [];
    } else if (q.type === 'likert') {
      values[fieldId] = null;
    } else {
      values[fieldId] = '';
    }
  }
  return values;
}

/**
 * Validates survey answers against question configurations (required, minLength, etc.).
 */
export function validateSurvey(
  questions: SurveyQuestionConfig[],
  values: Record<string, any>
): { isValid: boolean; missing: string[] } {
  const missing: string[] = [];

  for (const q of questions) {
    if (q.required === false) continue;

    if (q.type === 'likert_group') {
      for (const item of q.items) {
        const itemId = item.id || item.key!;
        const val = values[itemId];
        if (val === null || val === undefined || typeof val !== 'number') {
          missing.push(`${item.leftAnchor} – ${item.rightAnchor}`);
        }
      }
      continue;
    }

    const fieldId = q.id || q.key!;
    const val = values[fieldId];

    if (q.type === 'likert') {
      if (val === null || val === undefined || typeof val !== 'number') {
        missing.push(q.title);
      }
    } else if (q.type === 'text' || q.type === 'textarea') {
      if (q.type === 'text' && q.preferNotToAnswerLabel && values[`${fieldId}_prefer_not`]) {
        continue;
      }
      const str = typeof val === 'string' ? val.trim() : '';
      const min = q.minLength ?? 1;
      if (str.length < min) {
        missing.push(q.title);
      }
    } else if (q.type === 'checkbox_group') {
      if (!Array.isArray(val) || val.length === 0) {
        missing.push(q.title);
      }
    } else if (q.type === 'radio') {
      if (!val || typeof val !== 'string' || val.trim() === '') {
        missing.push(q.title);
      } else if (q.allowSelfDescribe && val === (q.selfDescribeValue || 'self-describe')) {
        const selfDesc = values[`${fieldId}_self`] || values[`${fieldId}Self`] || '';
        if (typeof selfDesc !== 'string' || selfDesc.trim().length === 0) {
          missing.push(`${q.title} (Self-description)`);
        }
      }
    }
  }

  return {
    isValid: missing.length === 0,
    missing
  };
}

/**
 * Prepares survey questions, randomly shuffling items in question groups when configured.
 */
export function prepareSurveyQuestions(questions: SurveyQuestionConfig[]): SurveyQuestionConfig[] {
  return questions.map((q) => {
    if (q.type === 'likert_group' && q.randomizeItems) {
      return {
        ...q,
        items: shuffleTrials(q.items)
      };
    }
    if (q.type === 'checkbox_group' && q.noneOptionValue) {
      const shuffleable = q.options.filter((o) => o.value !== q.noneOptionValue);
      const noneOpt = q.options.filter((o) => o.value === q.noneOptionValue);
      return { ...q, options: [...shuffleTrials(shuffleable), ...noneOpt] };
    }
    return q;
  });
}

export type StudyFlowStep =
  | 'welcome'
  | 'consent'
  | 'demographics'
  | 'instructions'
  | 'trials'
  | 'comments'
  | 'complete'
  | 'failed';

export interface StudyFlowToggles {
  enableConsent: boolean;
  enableDemographics: boolean;
  enableInstructions: boolean;
  enableComments: boolean;
  enableBotDetection: boolean;
}

/**
 * Resolves the next enabled study step given `STUDY_STEPS` toggles.
 */
export function getNextExperimentStep(
  currentStep: StudyFlowStep,
  steps: StudyFlowToggles
): StudyFlowStep {
  if (currentStep === 'welcome') {
    if (steps.enableConsent) return 'consent';
    if (steps.enableDemographics) return 'demographics';
    if (steps.enableInstructions) return 'instructions';
    return 'trials';
  }
  if (currentStep === 'consent') {
    if (steps.enableDemographics) return 'demographics';
    if (steps.enableInstructions) return 'instructions';
    return 'trials';
  }
  if (currentStep === 'demographics') {
    if (steps.enableInstructions) return 'instructions';
    return 'trials';
  }
  if (currentStep === 'instructions') {
    return 'trials';
  }
  if (currentStep === 'trials') {
    return steps.enableComments ? 'comments' : 'complete';
  }
  return 'complete';
}

