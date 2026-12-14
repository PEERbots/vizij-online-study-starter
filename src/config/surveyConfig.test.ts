import { describe, it, expect } from 'vitest';
import {
  TRIAL_QUESTIONS,
  DEMOGRAPHIC_QUESTIONS,
  SURVEY_STEPS,
  LIKERT_QUESTIONS,
  getInitialSurveyValues,
  validateSurvey,
  PROLIFIC_CONFIG
} from './surveyConfig';
import type { SurveyQuestionConfig, LikertGroupQuestionConfig } from '../types/survey';

describe('surveyConfig dynamic survey engine', () => {
  it('specifies experiment steps with their respective questions', () => {
    expect(SURVEY_STEPS.trials).toBeDefined();
    expect(SURVEY_STEPS.trials.id).toBe('trials');
    expect(SURVEY_STEPS.trials.questions).toHaveLength(4);
    expect(SURVEY_STEPS.trials.questions).toEqual(TRIAL_QUESTIONS);

    const likertGroup = SURVEY_STEPS.trials.questions[0] as LikertGroupQuestionConfig;
    expect(likertGroup.type).toBe('likert_group');
    expect(likertGroup.items).toHaveLength(7);
    expect(likertGroup.items).toEqual(LIKERT_QUESTIONS);

    expect(SURVEY_STEPS.demographics).toBeDefined();
    expect(SURVEY_STEPS.demographics.id).toBe('demographics');
    expect(SURVEY_STEPS.demographics.questions).toHaveLength(5);
    expect(SURVEY_STEPS.demographics.questions).toEqual(DEMOGRAPHIC_QUESTIONS);
  });

  it('generates correct initial values for all question types including likert_group in TRIAL_QUESTIONS', () => {
    const initial = getInitialSurveyValues(TRIAL_QUESTIONS);

    expect(initial.human_likeness).toBeNull();
    expect(initial.friendliness).toBeNull();
    expect(initial.intelligence).toBeNull();
    expect(initial.trustworthiness).toBeNull();
    expect(initial.age_impression).toBeNull();
    expect(initial.gender_impression).toBeNull();
    expect(initial.overall_likeability).toBeNull();
    expect(initial.explanation).toBe('');
    expect(initial.robot_name).toBe('');
    expect(initial.job_suitability).toEqual([]);
  });

  it('validates required fields, likert_group scales, minLength, and checkbox groups', () => {
    const questions: SurveyQuestionConfig[] = [
      {
        id: 'scales',
        type: 'likert_group',
        title: 'Q1. Scales',
        items: [
          { id: 'scale_a', leftAnchor: 'Cold', rightAnchor: 'Warm' },
          { id: 'scale_b', leftAnchor: 'Slow', rightAnchor: 'Fast' }
        ],
        required: true
      },
      {
        id: 'user_comment',
        type: 'textarea',
        title: 'User Comment',
        minLength: 5,
        required: true
      },
      {
        id: 'categories',
        type: 'checkbox_group',
        title: 'Categories',
        options: [
          { value: 'cat_a', label: 'Category A' },
          { value: 'cat_b', label: 'Category B' }
        ],
        required: true
      }
    ];

    // Empty values should fail validation
    const emptyValues = getInitialSurveyValues(questions);
    const resultEmpty = validateSurvey(questions, emptyValues);
    expect(resultEmpty.isValid).toBe(false);
    expect(resultEmpty.missing).toContain('Cold – Warm');
    expect(resultEmpty.missing).toContain('Slow – Fast');
    expect(resultEmpty.missing).toContain('User Comment');
    expect(resultEmpty.missing).toContain('Categories');

    // Partial values with short comment and missing scale_b
    const partialValues = {
      scale_a: 4,
      scale_b: null,
      user_comment: 'Hi', // shorter than minLength 5
      categories: ['cat_a']
    };
    const resultPartial = validateSurvey(questions, partialValues);
    expect(resultPartial.isValid).toBe(false);
    expect(resultPartial.missing).toContain('Slow – Fast');
    expect(resultPartial.missing).toContain('User Comment');

    // Valid values should pass
    const validValues = {
      scale_a: 4,
      scale_b: 2,
      user_comment: 'This is a long enough comment',
      categories: ['cat_a']
    };
    const resultValid = validateSurvey(questions, validValues);
    expect(resultValid.isValid).toBe(true);
    expect(resultValid.missing).toHaveLength(0);
  });

  it('validates radio options with self-describe requirement', () => {
    const questions: SurveyQuestionConfig[] = [
      {
        id: 'gender',
        type: 'radio',
        title: 'Gender Identity',
        options: [
          { value: 'woman', label: 'Woman' },
          { value: 'self-describe', label: 'Prefer to self-describe' }
        ],
        allowSelfDescribe: true,
        selfDescribeValue: 'self-describe',
        required: true
      }
    ];

    // Selected self-describe but left text blank
    const incomplete = { gender: 'self-describe', gender_self: '' };
    const resIncomplete = validateSurvey(questions, incomplete);
    expect(resIncomplete.isValid).toBe(false);
    expect(resIncomplete.missing[0]).toContain('Self-description');

    // Filled self-describe text
    const complete = { gender: 'self-describe', gender_self: 'Non-binary person' };
    const resComplete = validateSurvey(questions, complete);
    expect(resComplete.isValid).toBe(true);
  });

  it('configures Prolific completion code via environment variable with fallback', () => {
    // Default fallback
    expect(PROLIFIC_CONFIG.completionCode).toBe('C1234567');
    expect(PROLIFIC_CONFIG.getCompletionUrl()).toBe(
      'https://app.prolific.com/submissions/complete?cc=C1234567'
    );

    // Custom code override
    expect(PROLIFIC_CONFIG.getCompletionUrl('C9999999')).toBe(
      'https://app.prolific.com/submissions/complete?cc=C9999999'
    );

    // Failed completion code fallback (defaults to generic prolific page if unset)
    expect(PROLIFIC_CONFIG.failedCompletionCode).toBe('');
    expect(PROLIFIC_CONFIG.getFailedCompletionUrl()).toBe('https://app.prolific.com/');

    // Failed completion code with custom override
    expect(PROLIFIC_CONFIG.getFailedCompletionUrl('CFAIL001')).toBe(
      'https://app.prolific.com/submissions/complete?cc=CFAIL001'
    );
  });
});
