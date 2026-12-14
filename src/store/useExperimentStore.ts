import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getWithinSubjectsSequence } from '../utils/experimentalDesign';
import { getRobotFacesForVariant, type ExperimentVariant } from '../config/conditionConfig';
import { getExperimentVariant } from '../hooks/useExperimentVariant';
import type { ConditionId } from '../config';
import type { SessionType } from '../hooks/useProlificParams';

function currentVariantConditionIds(): ConditionId[] {
  return getRobotFacesForVariant(getExperimentVariant()).map((f) => f.stimulusId as ConditionId);
}

export type ExperimentStep = 'welcome' | 'consent' | 'demographics' | 'instructions' | 'trials' | 'comments' | 'complete' | 'failed';

export interface ExperimentStore {
  // Session & Sequence
  prolificPid: string;
  studyId: string;
  sessionId: string;
  sessionType: SessionType;
  experimentVariant: ExperimentVariant;
  blockSequence: ConditionId[];

  // Flow & Step
  step: ExperimentStep;
  currentBlockIndex: number;

  // Persisted survey & trial data
  demographics: Record<string, any>;
  trialSubmissions: Record<number, any>;
  studyComments: string;

  // Actions
  initSession: (params: { prolificPid: string; studyId: string; sessionId: string; sessionType: SessionType }) => void;
  setBlockSequence: (blockSequence: ConditionId[]) => void;
  setStep: (step: ExperimentStep) => void;
  setCurrentBlockIndex: (index: number | ((prev: number) => number)) => void;
  setDemographics: (data: Record<string, any>) => void;
  setDemographicField: (field: string, value: any) => void;
  saveTrialSubmission: (trialNumber: number, data: any) => void;
  setStudyComments: (comments: string) => void;
  setParticipantId: (pid: string) => void;
  resetExperiment: () => void;
}

export const EXPERIMENT_STORAGE_KEY = 'vizij_experiment_session';

export const useExperimentStore = create<ExperimentStore>()(
  persist(
    (set, get) => ({
      prolificPid: '',
      studyId: '',
      sessionId: '',
      sessionType: 'local',
      experimentVariant: 'dynamic',
      blockSequence: [],
      step: 'welcome',
      currentBlockIndex: 0,
      demographics: {},
      trialSubmissions: {},
      studyComments: '',

      initSession: (params) => {
        const state = get();
        const variant = getExperimentVariant();
        if (state.sessionId === params.sessionId && state.blockSequence.length > 0 && state.experimentVariant === variant) return;
        const pid = params.prolificPid || params.sessionId || 'DEFAULT_PARTICIPANT';
        set({
          ...params,
          experimentVariant: variant,
          blockSequence:
            state.blockSequence.length > 0 && state.prolificPid === params.prolificPid && state.experimentVariant === variant
              ? state.blockSequence
              : getWithinSubjectsSequence(pid, currentVariantConditionIds())
        });
      },

      setBlockSequence: (blockSequence) => set({ blockSequence }),

      setStep: (step) => set({ step }),
      setCurrentBlockIndex: (updater) =>
        set((s) => ({
          currentBlockIndex: typeof updater === 'function' ? updater(s.currentBlockIndex) : updater
        })),

      setDemographics: (demographics) => set({ demographics }),
      setDemographicField: (field, value) =>
        set((s) => ({
          demographics: { ...s.demographics, [field]: value }
        })),

      saveTrialSubmission: (trialNumber, data) =>
        set((s) => ({
          trialSubmissions: { ...s.trialSubmissions, [trialNumber]: data }
        })),

      setStudyComments: (studyComments) => set({ studyComments }),

      setParticipantId: (pid: string) => {
        const trimmed = pid.trim();
        if (!trimmed) return;
        const state = get();
        const timestamp = Date.now();
        const newSessionId = state.sessionType === 'pilot'
          ? `PILOT_SESSION_${trimmed}_${timestamp}`
          : (state.sessionType === 'local' ? `LOCAL_SESSION_${trimmed}_${timestamp}` : `SESSION_${trimmed}_${timestamp}`);
        set({
          prolificPid: trimmed,
          sessionId: newSessionId,
          blockSequence: getWithinSubjectsSequence(trimmed, currentVariantConditionIds())
        });
      },

      resetExperiment: () => {
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            localStorage.removeItem(EXPERIMENT_STORAGE_KEY);
            sessionStorage.removeItem(EXPERIMENT_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
        set({
          prolificPid: '',
          studyId: '',
          sessionId: '',
          sessionType: 'local',
          experimentVariant: 'dynamic',
          blockSequence: [],
          step: 'welcome',
          currentBlockIndex: 0,
          demographics: {},
          trialSubmissions: {},
          studyComments: ''
        });
      }
    }),
    {
      name: EXPERIMENT_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage)
    }
  )
);
