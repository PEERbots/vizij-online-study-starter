// src/config/surveyConfig.ts
import type {
  SelectOption,
  LikertScaleItem,
  SurveyQuestionConfig,
  SurveyStepConfig
} from '../types/survey';

// Re-export types & utilities for convenience
export * from '../types/survey';
export { getInitialSurveyValues, validateSurvey } from '../utils/surveyUtils';

/**
 * ============================================================================
 * SURVEY & EXPERIMENT STEP CONFIGURATION
 * ============================================================================
 * Declarative specification of experiment steps, option lists, and questions.
 * (Type definitions are maintained separately in src/types/survey.ts).
 */

// ----------------------------------------------------------------------------
// Select / Option Lists
// ----------------------------------------------------------------------------

export const DEMOGRAPHIC_GENDER_OPTIONS: SelectOption[] = [
  { value: 'Woman', label: 'Woman' },
  { value: 'Man', label: 'Man' },
  { value: 'Non-binary', label: 'Non-binary' },
  { value: 'self-describe', label: 'Prefer to self-describe' },
  { value: 'prefer-not-to-answer', label: 'Prefer not to answer' }
];

export const DEMOGRAPHIC_RACE_OPTIONS: SelectOption[] = [
  { value: 'Asian / PI', label: 'Asian or Pacific Islander' },
  { value: 'Black / AA', label: 'Black or African American' },
  { value: 'Hispanic / Latino', label: 'Hispanic or Latino' },
  { value: 'White / Caucasian', label: 'White / Caucasian' },
  { value: 'Middle Eastern / North African', label: 'Middle Eastern or North African' },
  { value: 'Native American / Alaska Native', label: 'Native American or Alaska Native' },
  { value: 'self-describe', label: 'Prefer to self-describe' },
  { value: 'prefer-not-to-answer', label: 'Prefer not to answer' }
];

export const DEMOGRAPHIC_EDUCATION_OPTIONS: SelectOption[] = [
  { value: 'Less than high school', label: 'Less than high school' },
  { value: 'High school diploma', label: 'High school diploma or equivalent' },
  { value: 'Some college', label: 'Some college' },
  { value: 'Associate degree', label: 'Associate degree' },
  { value: "Bachelor's degree", label: 'Bachelor’s degree' },
  { value: "Master's degree", label: 'Master’s degree' },
  { value: 'Doctoral degree', label: 'Doctoral or professional degree' },
  { value: 'prefer-not-to-answer', label: 'Prefer not to answer' }
];

export const DEMOGRAPHIC_RELATIONSHIP_OPTIONS: SelectOption[] = [
  { value: 'work_with_robots', label: 'I work with robots.' },
  { value: 'study_robots', label: 'I study or have studied robots.' },
  { value: 'own_robot', label: 'I own a robot.' },
  { value: 'media_robots', label: 'I watch or read media that includes robots.' },
  { value: 'none', label: 'None of the above.' },
  { value: 'prefer_not_to_answer', label: 'Prefer not to answer.' }
];

export const JOB_SUITABILITY_OPTIONS: SelectOption[] = [
  { value: 'education', label: 'Education' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'healthcare', label: 'Healthcare' },
  { value: 'home', label: 'Home' },
  { value: 'industrial', label: 'Industrial / Factory' },
  { value: 'research', label: 'Research' },
  { value: 'service', label: 'Service, such as hotels, restaurants, or shops' },
  { value: 'security', label: 'Security, such as surveillance or security guard' },
  { value: 'none', label: 'None of the above' }
];

// ----------------------------------------------------------------------------
// Scales: Likert Scale Group Items for Q1
// ----------------------------------------------------------------------------

export const LIKERT_QUESTIONS: LikertScaleItem[] = [
  {
    id: 'human_likeness',
    key: 'human_likeness',
    label: 'Human Likeness',
    leftAnchor: 'Machinelike',
    rightAnchor: 'Humanlike',
    min: 1,
    max: 5
  },
  {
    id: 'friendliness',
    key: 'friendliness',
    label: 'Friendliness',
    leftAnchor: 'Unfriendly',
    rightAnchor: 'Friendly',
    min: 1,
    max: 5
  },
  {
    id: 'intelligence',
    key: 'intelligence',
    label: 'Intelligence',
    leftAnchor: 'Unintelligent',
    rightAnchor: 'Intelligent',
    min: 1,
    max: 5
  },
  {
    id: 'trustworthiness',
    key: 'trustworthiness',
    label: 'Trustworthiness',
    leftAnchor: 'Untrustworthy',
    rightAnchor: 'Trustworthy',
    min: 1,
    max: 5
  },
  {
    id: 'age_impression',
    key: 'age_impression',
    label: 'Age Impression',
    leftAnchor: 'Childlike',
    rightAnchor: 'Mature',
    min: 1,
    max: 5
  },
  {
    id: 'gender_impression',
    key: 'gender_impression',
    label: 'Gender Impression',
    leftAnchor: 'Masculine',
    rightAnchor: 'Feminine',
    min: 1,
    max: 5
  },
  {
    id: 'overall_likeability',
    key: 'overall_likeability',
    label: 'Overall Likeability',
    leftAnchor: 'Dislike',
    rightAnchor: 'Like',
    min: 1,
    max: 5
  }
];

// ----------------------------------------------------------------------------
// Questions: Trial Evaluation Step
// ----------------------------------------------------------------------------

export const TRIAL_QUESTIONS: SurveyQuestionConfig[] = [
  {
    id: 'ratings_group',
    key: 'ratings_group',
    type: 'likert_group',
    title: 'Q1. Please rate this robot along these scales:',
    randomizeItems: true,
    items: LIKERT_QUESTIONS,
    required: true
  },
  {
    id: 'explanation',
    key: 'explanation',
    type: 'textarea',
    title: 'Q2. Explanation',
    description: 'Please briefly explain why you gave this robot face the ratings above:',
    placeholder: 'Explain your ratings...',
    minLength: 5,
    required: true
  },
  {
    id: 'robot_name',
    key: 'robot_name',
    type: 'text',
    title: 'Q3. Robot Name',
    description: 'Please give this robot a short name:',
    placeholder: 'Enter short name...',
    minLength: 2,
    required: true
  },
  {
    id: 'job_suitability',
    key: 'job_suitability',
    type: 'checkbox_group',
    title: 'Q4. Job or Role Suitability',
    description: 'Which jobs or roles do you think this robot would be suitable for? (Select all that apply)',
    options: JOB_SUITABILITY_OPTIONS,
    noneOptionValue: 'none',
    required: true
  }
];

// ----------------------------------------------------------------------------
// Questions: Demographics Step
// ----------------------------------------------------------------------------

export const DEMOGRAPHIC_QUESTIONS: SurveyQuestionConfig[] = [
  {
    id: 'birth_year',
    key: 'birth_year',
    type: 'text',
    title: 'D1. Birth Year',
    description: 'What year were you born in? (YYYY)',
    placeholder: 'e.g. 1995',
    minLength: 4,
    maxLength: 4,
    preferNotToAnswerLabel: 'Prefer not to answer',
    required: true
  },
  {
    id: 'gender',
    key: 'gender',
    type: 'radio',
    title: 'D2. Gender',
    description: 'How do you describe your gender identity?',
    options: DEMOGRAPHIC_GENDER_OPTIONS,
    allowSelfDescribe: true,
    selfDescribeValue: 'self-describe',
    required: true
  },
  {
    id: 'race_ethnicity',
    key: 'race_ethnicity',
    type: 'radio',
    title: 'D3. Race / Ethnicity',
    description: 'Which racial or ethnic category best describes you?',
    options: DEMOGRAPHIC_RACE_OPTIONS,
    allowSelfDescribe: true,
    selfDescribeValue: 'self-describe',
    required: true
  },
  {
    id: 'education_level',
    key: 'education_level',
    type: 'radio',
    title: 'D4. Education Level',
    description: 'What is the highest level of education you have completed?',
    options: DEMOGRAPHIC_EDUCATION_OPTIONS,
    required: true
  },
  {
    id: 'robot_relationship',
    key: 'robot_relationship',
    type: 'checkbox_group',
    title: 'D5. Prior Robot Experience',
    description: 'Which of the following describes your relationship with robots? (Select all that apply)',
    options: DEMOGRAPHIC_RELATIONSHIP_OPTIONS,
    noneOptionValue: 'none',
    required: true
  }
];

// ----------------------------------------------------------------------------
// Master Experiment Steps Specification
// ----------------------------------------------------------------------------

export const SURVEY_STEPS: Record<string, SurveyStepConfig> = {
  demographics: {
    id: 'demographics',
    title: 'Demographic Information',
    description: 'Basic participant background and demographic survey.',
    questions: DEMOGRAPHIC_QUESTIONS
  },
  trials: {
    id: 'trials',
    title: 'Face Evaluation',
    description: 'Evaluation questionnaire presented for each 3D robot face condition.',
    questions: TRIAL_QUESTIONS
  }
};

// Post-trial timing settings
export const POST_TRIAL_QUESTIONS = {
  minInspectionTimeSeconds: 5,
};

// Prolific Integration Configuration
export const PROLIFIC_CONFIG = {
  get completionCode(): string {
    return import.meta.env.VITE_PROLIFIC_COMPLETION_CODE || 'C1234567';
  },
  getCompletionUrl(code?: string): string {
    const finalCode = code || this.completionCode;
    return `https://app.prolific.com/submissions/complete?cc=${finalCode}`;
  },
  get failedCompletionCode(): string {
    return import.meta.env.VITE_PROLIFIC_FAILED_COMPLETION_CODE || '';
  },
  getFailedCompletionUrl(code?: string): string {
    const finalCode = code || this.failedCompletionCode;
    return finalCode
      ? `https://app.prolific.com/submissions/complete?cc=${finalCode}`
      : 'https://app.prolific.com/';
  }
};


