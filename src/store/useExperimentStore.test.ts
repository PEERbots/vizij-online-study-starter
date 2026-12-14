// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { useExperimentStore } from './useExperimentStore';
import { ROBOT_FACES } from '../config/conditionConfig';

describe('useExperimentStore (streamlined persist store)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useExperimentStore.getState().resetExperiment();
  });

  it('initializes session parameters and Latin Square block sequence', () => {
    const store = useExperimentStore.getState();
    store.initSession({
      prolificPid: 'TEST_PID_1',
      studyId: 'STUDY_1',
      sessionId: 'SESS_1',
      sessionType: 'prolific'
    });

    const state = useExperimentStore.getState();
    expect(state.prolificPid).toBe('TEST_PID_1');
    expect(state.studyId).toBe('STUDY_1');
    expect(state.sessionId).toBe('SESS_1');
    expect(state.blockSequence).toHaveLength(ROBOT_FACES.length);
  });

  it('persists demographics updates', () => {
    const store = useExperimentStore.getState();
    store.setDemographicField('gender', 'Non-binary');
    store.setDemographicField('birthYear', '1996');

    const state = useExperimentStore.getState();
    expect(state.demographics.gender).toBe('Non-binary');
    expect(state.demographics.birthYear).toBe('1996');
  });

  it('saves trial submissions map with arbitrary response payloads', () => {
    const store = useExperimentStore.getState();
    store.initSession({
      prolificPid: 'TEST_PID_2',
      studyId: 'STUDY_2',
      sessionId: 'SESS_2',
      sessionType: 'local'
    });

    store.saveTrialSubmission(1, {
      ratings: { friendliness: 5, human_likeness: 4, intelligence: 6 },
      q8Explanation: 'Very friendly face',
      q9RobotName: 'RoboFriend',
      q10JobSuitability: ['healthcare']
    });

    const state = useExperimentStore.getState();
    expect(state.trialSubmissions[1]).toBeDefined();
    expect(state.trialSubmissions[1].q9RobotName).toBe('RoboFriend');
    expect(state.trialSubmissions[1].ratings.friendliness).toBe(5);
  });

  it('resets experiment and wipes persisted state cleanly', () => {
    const store = useExperimentStore.getState();
    store.initSession({
      prolificPid: 'PID_RESET',
      studyId: 'STUDY_RESET',
      sessionId: 'SESS_RESET',
      sessionType: 'pilot'
    });
    store.setStep('trials');
    store.setCurrentBlockIndex(3);
    store.saveTrialSubmission(1, { ratings: { friendliness: 7 } });

    store.resetExperiment();

    const resetState = useExperimentStore.getState();
    expect(resetState.step).toBe('welcome');
    expect(resetState.currentBlockIndex).toBe(0);
    expect(resetState.trialSubmissions).toEqual({});
    expect(resetState.prolificPid).toBe('');
  });
});
