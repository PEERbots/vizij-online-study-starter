// src/types/survey.ts

/**
 * ============================================================================
 * SURVEY TYPE DEFINITIONS
 * ============================================================================
 * Defines structural types for questions, options, and experiment survey steps.
 */

export type QuestionType =
  | 'likert'
  | 'likert_group'
  | 'text'
  | 'textarea'
  | 'radio'
  | 'checkbox_group';

export interface SelectOption {
  value: string;
  label: string;
}

export interface BaseQuestionConfig {
  id: string; // Database field & state key
  title: string; // User-facing heading
  description?: string; // Subtitle / prompt text
  required?: boolean; // Defaults to true
  key?: string; // Backwards-compatible alias for id
}

export interface LikertScaleItem {
  id: string;
  key?: string;
  label?: string; // Optional human-readable label for reports/schema export
  leftAnchor: string;
  rightAnchor: string;
  min?: number; // Defaults to 1
  max?: number; // Defaults to 5
  step?: number; // Defaults to 1
}

export interface LikertQuestionConfig extends BaseQuestionConfig {
  type: 'likert';
  min?: number; // Defaults to 1
  max?: number; // Defaults to 5
  step?: number; // Defaults to 1
  leftAnchor: string;
  rightAnchor: string;
}

export interface LikertGroupQuestionConfig extends BaseQuestionConfig {
  type: 'likert_group';
  items: LikertScaleItem[];
  randomizeItems?: boolean;
}

export interface TextQuestionConfig extends BaseQuestionConfig {
  type: 'text';
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  /** Optional checkbox label (e.g. "Prefer not to answer") that lets participants opt out of a required text field. */
  preferNotToAnswerLabel?: string;
}

export interface TextareaQuestionConfig extends BaseQuestionConfig {
  type: 'textarea';
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  rows?: number;
}

export interface RadioQuestionConfig extends BaseQuestionConfig {
  type: 'radio';
  options: SelectOption[];
  allowSelfDescribe?: boolean;
  selfDescribeValue?: string; // e.g. 'self-describe'
}

export interface CheckboxGroupQuestionConfig extends BaseQuestionConfig {
  type: 'checkbox_group';
  options: SelectOption[];
  noneOptionValue?: string; // e.g. 'none'
}

export type SurveyQuestionConfig =
  | LikertQuestionConfig
  | LikertGroupQuestionConfig
  | TextQuestionConfig
  | TextareaQuestionConfig
  | RadioQuestionConfig
  | CheckboxGroupQuestionConfig;

export interface SurveyStepConfig {
  id: string;
  title?: string;
  description?: string;
  questions: SurveyQuestionConfig[];
}
