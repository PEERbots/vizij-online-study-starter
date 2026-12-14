// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useExperimentStore, EXPERIMENT_STORAGE_KEY } from '../store/useExperimentStore';
import * as firestoreClient from '../utils/firestoreClient';
import type { SurveyQuestionConfig } from '../types/survey';
import { getInitialSurveyValues, validateSurvey } from '../utils/surveyUtils';

// Mock Firebase Firestore methods to inspect document payloads
vi.mock('firebase/firestore', () => {
  return {
    getFirestore: vi.fn(() => ({})),
    doc: vi.fn((_db, coll, id) => ({ path: `${coll}/${id}` })),
    collection: vi.fn((_db, coll) => ({ path: coll })),
    setDoc: vi.fn(),
    addDoc: vi.fn(),
    serverTimestamp: vi.fn(() => 'MOCK_SERVER_TIMESTAMP'),
    FieldValue: class FieldValue {}
  };
});

import { addDoc, setDoc } from 'firebase/firestore';

describe('Survey Questions End-to-End Round Trip (LocalStorage & Firestore)', () => {
  // Define questions covering EVERY survey question type
  const testQuestions: SurveyQuestionConfig[] = [
    {
      id: 'likert_humanlike',
      type: 'likert',
      title: 'Human Likeness',
      leftAnchor: 'Machinelike',
      rightAnchor: 'Humanlike',
      min: 1,
      max: 5,
      required: true
    },
    {
      id: 'text_robot_name',
      type: 'text',
      title: 'Robot Name',
      placeholder: 'Enter name...',
      minLength: 2,
      required: true
    },
    {
      id: 'textarea_explanation',
      type: 'textarea',
      title: 'Explanation',
      placeholder: 'Explain why...',
      minLength: 5,
      required: true
    },
    {
      id: 'radio_gender_impression',
      type: 'radio',
      title: 'Gender Impression',
      options: [
        { value: 'feminine', label: 'Feminine' },
        { value: 'masculine', label: 'Masculine' },
        { value: 'neutral', label: 'Neutral' },
        { value: 'self-describe', label: 'Prefer to self-describe' }
      ],
      allowSelfDescribe: true,
      selfDescribeValue: 'self-describe',
      required: true
    },
    {
      id: 'checkbox_roles',
      type: 'checkbox_group',
      title: 'Roles & Jobs',
      options: [
        { value: 'healthcare', label: 'Healthcare' },
        { value: 'education', label: 'Education' },
        { value: 'none', label: 'None of the above' }
      ],
      noneOptionValue: 'none',
      required: true
    }
  ];

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useExperimentStore.getState().resetExperiment();
    vi.clearAllMocks();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'valid-api-key');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'valid-project-id');
  });

  it('verifies initial values and validation for all 5 question types', () => {
    const initial = getInitialSurveyValues(testQuestions);
    expect(initial.likert_humanlike).toBeNull();
    expect(initial.text_robot_name).toBe('');
    expect(initial.textarea_explanation).toBe('');
    expect(initial.radio_gender_impression).toBe('');
    expect(initial.checkbox_roles).toEqual([]);

    // Unanswered should fail validation
    const invalidCheck = validateSurvey(testQuestions, initial);
    expect(invalidCheck.isValid).toBe(false);
    expect(invalidCheck.missing).toHaveLength(5);

    // Answer all 5 question types
    const completedAnswers = {
      likert_humanlike: 5,
      text_robot_name: 'ViziBot',
      textarea_explanation: 'Expressive face with dynamic eyes and mouth animations',
      radio_gender_impression: 'neutral',
      checkbox_roles: ['healthcare', 'education']
    };

    const validCheck = validateSurvey(testQuestions, completedAnswers);
    expect(validCheck.isValid).toBe(true);
    expect(validCheck.missing).toHaveLength(0);
  });

  it('round-trips all question types through LocalStorage persistence with full fidelity', () => {
    const store = useExperimentStore.getState();
    store.initSession({
      prolificPid: 'PID_ROUNDTRIP_TEST',
      studyId: 'STUDY_ROUNDTRIP',
      sessionId: 'SESS_ROUNDTRIP_123',
      sessionType: 'prolific'
    });

    const trialAnswers = {
      likert_humanlike: 4,
      text_robot_name: 'RoboCompanion',
      textarea_explanation: 'Warm and friendly facial features that convey empathy.',
      radio_gender_impression: 'self-describe',
      radio_gender_impression_self: 'Androgynous robotic persona',
      checkbox_roles: ['healthcare', 'education'],
      response_time_ms: 8450,
      hover_count: 5
    };

    // 1. Save trial submission to store
    store.saveTrialSubmission(1, trialAnswers);

    // 2. Read raw localStorage to verify JSON serialization
    const rawStored = localStorage.getItem(EXPERIMENT_STORAGE_KEY);
    expect(rawStored).toBeTruthy();

    const parsed = JSON.parse(rawStored!);
    const storedTrial = parsed.state.trialSubmissions[1];
    expect(storedTrial).toBeDefined();

    // Verify all 5 data types in LocalStorage
    expect(typeof storedTrial.likert_humanlike).toBe('number');
    expect(storedTrial.likert_humanlike).toBe(4);

    expect(typeof storedTrial.text_robot_name).toBe('string');
    expect(storedTrial.text_robot_name).toBe('RoboCompanion');

    expect(typeof storedTrial.textarea_explanation).toBe('string');
    expect(storedTrial.textarea_explanation).toBe('Warm and friendly facial features that convey empathy.');

    expect(typeof storedTrial.radio_gender_impression).toBe('string');
    expect(storedTrial.radio_gender_impression).toBe('self-describe');
    expect(storedTrial.radio_gender_impression_self).toBe('Androgynous robotic persona');

    expect(Array.isArray(storedTrial.checkbox_roles)).toBe(true);
    expect(storedTrial.checkbox_roles).toEqual(['healthcare', 'education']);

    // 3. Re-read from Zustand store to ensure clean deserialization
    const rehydratedStore = useExperimentStore.getState();
    expect(rehydratedStore.trialSubmissions[1]).toEqual(trialAnswers);
  });

  it('round-trips all question types directly to Firestore trial_logs collection as top-level fields', async () => {
    const trialAnswers = {
      likert_humanlike: 3,
      text_robot_name: 'Aria',
      textarea_explanation: 'Has subtle mechanical nuances in eye geometry.',
      radio_gender_impression: 'feminine',
      checkbox_roles: ['education'],
      response_time_ms: 12300,
      hover_count: 2
    };

    const result = await firestoreClient.logDatabase('trial_logs', {
      session_id: 'SESS_FIRESTORE_TEST',
      trial_number: 1,
      condition_name: 'robot_face_01',
      stimulus_id: 'face_01',
      ...trialAnswers
    });

    expect(result.error).toBeNull();
    expect(addDoc).toHaveBeenCalledTimes(1);

    // Inspect the exact payload passed to Firestore addDoc
    const payloadPassed = vi.mocked(addDoc).mock.calls[0][1];

    expect(payloadPassed).toMatchObject({
      session_id: 'SESS_FIRESTORE_TEST',
      trial_number: 1,
      condition_name: 'robot_face_01',
      stimulus_id: 'face_01',
      // Likert question -> number
      likert_humanlike: 3,
      // Text question -> string
      text_robot_name: 'Aria',
      // Textarea question -> string
      textarea_explanation: 'Has subtle mechanical nuances in eye geometry.',
      // Radio question -> string
      radio_gender_impression: 'feminine',
      // Checkbox group -> string array
      checkbox_roles: ['education'],
      response_time_ms: 12300,
      hover_count: 2,
      server_timestamp: 'MOCK_SERVER_TIMESTAMP'
    });
  });

  it('round-trips demographics survey questions to LocalStorage and Firestore demographics collection', async () => {
    const store = useExperimentStore.getState();
    const demographicAnswers = {
      birth_year: '1992',
      gender: 'Woman',
      race_ethnicity: 'Asian / PI',
      education_level: "Bachelor's degree",
      robot_relationship: ['work_with_robots', 'media_robots']
    };

    // 1. LocalStorage update
    store.setDemographics(demographicAnswers);
    expect(useExperimentStore.getState().demographics).toEqual(demographicAnswers);

    const rawStored = localStorage.getItem(EXPERIMENT_STORAGE_KEY);
    const parsed = JSON.parse(rawStored!);
    expect(parsed.state.demographics).toEqual(demographicAnswers);

    // 2. Firestore demographics document write (using setDoc with session_id)
    const result = await firestoreClient.logDatabase('demographics', {
      session_id: 'SESS_DEMO_123',
      ...demographicAnswers,
      duration_ms: 15400
    });

    expect(result.error).toBeNull();
    expect(setDoc).toHaveBeenCalledTimes(1);

    const payloadPassed = vi.mocked(setDoc).mock.calls[0][1];
    expect(payloadPassed).toMatchObject({
      session_id: 'SESS_DEMO_123',
      birth_year: '1992',
      gender: 'Woman',
      race_ethnicity: 'Asian / PI',
      education_level: "Bachelor's degree",
      robot_relationship: ['work_with_robots', 'media_robots'],
      duration_ms: 15400,
      server_timestamp: 'MOCK_SERVER_TIMESTAMP'
    });
  });

  it('correctly associates edited pilot ID and custom participant ID in Firestore payloads', async () => {
    useExperimentStore.setState({ sessionType: 'pilot' });
    const { updateStoredParticipantId } = await import('../hooks/useProlificParams');
    updateStoredParticipantId('PILOT_TESTER_SAMY');

    const state = useExperimentStore.getState();
    expect(state.prolificPid).toBe('PILOT_TESTER_SAMY');
    expect(state.sessionId).toContain('PILOT_SESSION_PILOT_TESTER_SAMY_');

    // Simulate Firestore trial write with the updated participant ID
    const trialLogResult = await firestoreClient.logDatabase('trial_logs', {
      session_id: state.sessionId,
      participant_id: state.prolificPid,
      pilot_id: state.prolificPid,
      prolific_pid: state.prolificPid,
      session_type: state.sessionType,
      trial_number: 1,
      condition_name: 'test_condition'
    });

    expect(trialLogResult.error).toBeNull();
    const lastAddDocCall = vi.mocked(addDoc).mock.calls[vi.mocked(addDoc).mock.calls.length - 1][1];
    expect(lastAddDocCall).toMatchObject({
      participant_id: 'PILOT_TESTER_SAMY',
      pilot_id: 'PILOT_TESTER_SAMY',
      prolific_pid: 'PILOT_TESTER_SAMY',
      session_id: expect.stringContaining('PILOT_TESTER_SAMY')
    });
  });
});
