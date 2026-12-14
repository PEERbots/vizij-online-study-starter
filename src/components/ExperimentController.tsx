import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Button } from 'baseui/button';
import { Checkbox } from 'baseui/checkbox';
import { Textarea } from 'baseui/textarea';
import { useProlificParams, clearStoredSession, updateStoredParticipantId } from '../hooks/useProlificParams';
import { useExperimentVariant } from '../hooks/useExperimentVariant';
import { generateBalancedLatinSquare, getSequenceByAssignmentIndex, pickLeastUsedSequenceIndex } from '../utils/experimentalDesign';
import { logDatabase, getUsedSequenceIndicesForVariant } from '../utils/firestoreClient';
import {
  EXPERIMENT_META,
  FIXED_VISUAL_SETTINGS,
  getRobotFacesForVariant,
  POST_TRIAL_QUESTIONS,
  STUDY_STEPS,
  TRIAL_QUESTIONS,
  getInitialSurveyValues,
  validateSurvey,
  PROLIFIC_CONFIG
} from '../config/experimentConfig';
import type { ConditionId, StudyStepToggles, SurveyQuestionConfig } from '../config/experimentConfig';
import consentFormMd from '../../experiment_docs/consent_form.md?raw';
import introMd from '../../experiment_docs/intro.md?raw';
import introLeftMd from '../../experiment_docs/intro_left.md?raw';
import debriefMd from '../../experiment_docs/debrief.md?raw';
import { ViziJRobotFace } from './VizijSceneViewer';
import { DynamicSurveyRenderer } from './DynamicSurveyRenderer';
import { DemographicsStep } from './DemographicsStep';
import { useMouseTracking } from '../hooks/useMouseTracking';
import { renderMarkdown } from '../utils/markdownUtils';
import { prepareSurveyQuestions, getNextExperimentStep } from '../utils/surveyUtils';
import { useExperimentStore, type ExperimentStep } from '../store/useExperimentStore';

function parseUrlNavigation(search: string, maxTrials: number): { step?: ExperimentStep; trialIndex?: number } {
  const searchParams = new URLSearchParams(search);
  const urlStepParam = searchParams.get('step');
  const urlTrialParam = searchParams.get('trial');

  let step: ExperimentStep | undefined;
  if (urlStepParam) {
    if (urlStepParam === 'trial' || urlStepParam === 'trials') {
      step = 'trials';
    } else if (['welcome', 'consent', 'demographics', 'instructions', 'comments', 'complete', 'failed'].includes(urlStepParam)) {
      step = urlStepParam as ExperimentStep;
    }
  }

  let trialIndex: number | undefined;
  if (urlTrialParam) {
    const trialNum = parseInt(urlTrialParam, 10);
    if (!isNaN(trialNum) && trialNum >= 1 && trialNum <= maxTrials) {
      trialIndex = trialNum - 1;
    }
  }

  return { step, trialIndex };
}

export interface ExperimentControllerProps {
  /** Optional override for `STUDY_STEPS` toggles (useful for testing or custom wrappers). */
  stepOverrides?: Partial<StudyStepToggles>;
}

export function ExperimentController({ stepOverrides }: ExperimentControllerProps = {}) {
  const steps: StudyStepToggles = useMemo(
    () => ({ ...STUDY_STEPS, ...stepOverrides }),
    [stepOverrides]
  );
  const prolificParams = useProlificParams();
  const variant = useExperimentVariant();
  const ROBOT_FACES = useMemo(() => getRobotFacesForVariant(variant), [variant]);

  const {
    prolificPid: storePid,
    studyId: storeStudyId,
    sessionId: storeSessionId,
    sessionType: storeSessionType,
    step,
    setStep,
    blockSequence,
    setBlockSequence,
    currentBlockIndex,
    setCurrentBlockIndex,
    demographics,
    setDemographicField,
    trialSubmissions,
    saveTrialSubmission,
    studyComments,
    setStudyComments,
    resetExperiment
  } = useExperimentStore();

  const prolificPid = storePid || prolificParams.prolificPid;
  const studyId = storeStudyId || prolificParams.studyId;
  const sessionId = storeSessionId || prolificParams.sessionId;
  const sessionType = storeSessionType || prolificParams.sessionType;

  const [consentChecked, setConsentChecked] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [honeypotValue, setHoneypotValue] = useState('');
  const consentContainerRef = useRef<HTMLDivElement>(null);
  const { getTelemetry: getMouseTelemetry, resetTracking: resetMouseTracking } = useMouseTracking();

  const [pilotIdInput, setPilotIdInput] = useState(prolificPid || '');

  useEffect(() => {
    if (prolificPid) {
      setPilotIdInput(prolificPid);
    }
  }, [prolificPid]);

  const handleSavePilotId = (newId: string) => {
    const trimmed = newId.trim();
    if (!trimmed) return;
    updateStoredParticipantId(trimmed);
  };

  const demAiTrap = typeof demographics?.aiTrap === 'string' ? demographics.aiTrap : '';
  const setDemAiTrap = useCallback((val: string) => setDemographicField('aiTrap', val), [setDemographicField]);

  // Active trial form local state
  const [trialStartTime, setTrialStartTime] = useState(0);
  const [hoverCount, setHoverCount] = useState(0);
  const incrementHoverCount = useCallback(() => setHoverCount((prev) => prev + 1), []);
  const [activeQuestions, setActiveQuestions] = useState<SurveyQuestionConfig[]>(() =>
    prepareSurveyQuestions(TRIAL_QUESTIONS)
  );
  const [trialAnswers, setTrialAnswers] = useState<Record<string, any>>(() =>
    getInitialSurveyValues(TRIAL_QUESTIONS)
  );

  const handleFieldChange = useCallback((fieldId: string, value: any) => {
    setTrialAnswers((prev) => ({ ...prev, [fieldId]: value }));
  }, []);

  const [isInspectionPeriodActive, setIsInspectionPeriodActive] = useState(false);
  const [inspectionTimeRemaining, setInspectionTimeRemaining] = useState(0);
  const [isSubmittingTrial, setIsSubmittingTrial] = useState(false);
  const isSubmittingRef = useRef(false);

  const resetTrialForm = useCallback(() => {
    setTrialAnswers(getInitialSurveyValues(TRIAL_QUESTIONS));
    setHoverCount(0);
    setTrialStartTime(performance.now());
    setActiveQuestions(prepareSurveyQuestions(TRIAL_QUESTIONS));
  }, []);

  const handleConsentScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight <= 25) {
      setHasScrolledToBottom(true);
    }
  }, [setHasScrolledToBottom]);

  useEffect(() => {
    if (step === 'consent') {
      const el = consentContainerRef.current;
      if (el && el.scrollHeight <= el.clientHeight + 25) {
        setHasScrolledToBottom(true);
      }
    }
  }, [step, setHasScrolledToBottom]);

  // Layout states
  const [isAnimating, setIsAnimating] = useState(false);
  const [isScreenTooSmall, setIsScreenTooSmall] = useState(false);

  // Mandatory 3D face inspection countdown timer
  useEffect(() => {
    if (!isInspectionPeriodActive || inspectionTimeRemaining <= 0) return;

    const timer = setInterval(() => {
      setInspectionTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsInspectionPeriodActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isInspectionPeriodActive, inspectionTimeRemaining, setIsInspectionPeriodActive, setInspectionTimeRemaining]);

  const questionsContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (questionsContainerRef.current) {
      questionsContainerRef.current.scrollTop = 0;
    }
  }, [currentBlockIndex]);

  useEffect(() => {
    const handleResize = () =>
      setIsScreenTooSmall(!EXPERIMENT_META.allowMobile && window.innerWidth < EXPERIMENT_META.minScreenWidthPx);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const updateUrlState = useCallback((targetStep: ExperimentStep, trialIdx?: number, replace = false) => {
    const url = new URL(window.location.href);
    url.searchParams.set('step', targetStep === 'trials' ? 'trial' : targetStep);
    
    if (targetStep === 'trials' && trialIdx !== undefined) {
      url.searchParams.set('trial', (trialIdx + 1).toString());
    } else {
      url.searchParams.delete('trial');
    }

    if (replace) {
      window.history.replaceState({}, '', url.toString());
    } else {
      window.history.pushState({}, '', url.toString());
    }
  }, []);

  // 1. Initial URL search params restore on mount
  const hasMountedUrlRef = useRef(false);
  useEffect(() => {
    if (hasMountedUrlRef.current) return;
    hasMountedUrlRef.current = true;

    const { step: restoredStep, trialIndex } = parseUrlNavigation(window.location.search, ROBOT_FACES.length);

    if (restoredStep) {
      setStep(restoredStep);
    } else if (step && step !== 'welcome') {
      updateUrlState(step, currentBlockIndex, true);
    }

    if (trialIndex !== undefined) {
      setCurrentBlockIndex(trialIndex);
    }
  }, [step, currentBlockIndex, ROBOT_FACES.length, setStep, setCurrentBlockIndex, updateUrlState]);

  // 2. Popstate listener for browser Back / Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const { step: restoredStep, trialIndex } = parseUrlNavigation(window.location.search, ROBOT_FACES.length);
      setStep(restoredStep ?? 'welcome');
      setCurrentBlockIndex(trialIndex ?? 0);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [ROBOT_FACES.length, setStep, setCurrentBlockIndex]);

  // 3. Load or reset trial when navigating to/between trials
  useEffect(() => {
    if (step === 'trials') {
      const minSecs = POST_TRIAL_QUESTIONS.minInspectionTimeSeconds || 0;
      const saved = trialSubmissions[currentBlockIndex + 1];
      if (saved) {
        const restoredAnswers = { ...getInitialSurveyValues(TRIAL_QUESTIONS) };
        for (const k of Object.keys(saved)) {
          if (k !== 'response_time_ms' && k !== 'hover_count' && k !== 'ratings') {
            restoredAnswers[k] = saved[k];
          }
        }
        if (saved.ratings && typeof saved.ratings === 'object') {
          Object.assign(restoredAnswers, saved.ratings);
        }

        setTrialAnswers(restoredAnswers);
        setIsInspectionPeriodActive(false);
        setInspectionTimeRemaining(0);
        setTrialStartTime(performance.now());
      } else {
        resetTrialForm();
        if (minSecs > 0) {
          setIsInspectionPeriodActive(true);
          setInspectionTimeRemaining(minSecs);
        } else {
          setIsInspectionPeriodActive(false);
          setInspectionTimeRemaining(0);
        }
      }
    }
  }, [step, currentBlockIndex, trialSubmissions, resetTrialForm]);

  const currentConditionId = blockSequence[currentBlockIndex] || ROBOT_FACES[0].stimulusId as ConditionId;
  const currentCondition = FIXED_VISUAL_SETTINGS;

  const currentFace = useMemo(() => {
    return ROBOT_FACES.find(f => f.stimulusId === currentConditionId) || ROBOT_FACES[0];
  }, [ROBOT_FACES, currentConditionId]);

  const triggerTransition = (nextStep: () => void) => {
    setIsAnimating(true);
    setTimeout(() => {
      nextStep();
      setIsAnimating(false);
    }, 200);
  };

  // Step & trial timing refs
  const stepStartTimeRef = useRef<number>(performance.now());

  useEffect(() => {
    stepStartTimeRef.current = performance.now();
  }, [step]);

  const getSessionPayload = useCallback(() => {
    const payload: Record<string, any> = {
      session_id: sessionId,
      participant_id: prolificPid,
      prolific_pid: prolificPid,
      session_type: sessionType,
      experiment_variant: variant,
    };
    if (studyId) {
      payload.study_id = studyId;
    }
    if (sessionType === 'pilot' || sessionType === 'local') {
      payload.pilot_id = prolificPid;
    }
    return payload;
  }, [sessionId, prolificPid, studyId, sessionType, variant]);

  const assignLatinSquareAndStartSession = useCallback(
    async (extraSessionFields: Record<string, any>) => {
      const items = ROBOT_FACES.map(f => f.stimulusId as ConditionId);
      const totalSequences = generateBalancedLatinSquare(items).length;
      const usedIndices = await getUsedSequenceIndicesForVariant(variant);
      const seqIndex = pickLeastUsedSequenceIndex(usedIndices, totalSequences);
      setBlockSequence(getSequenceByAssignmentIndex(seqIndex, items));

      await logDatabase('sessions', {
        ...getSessionPayload(),
        study_id: studyId,
        latin_square_sequence_index: seqIndex,
        started_at: new Date().toISOString(),
        screen_width: window.innerWidth,
        screen_height: window.innerHeight,
        status: 'started',
        variant_status: `${variant}_started_v2`,
        ...extraSessionFields,
      });
    },
    [ROBOT_FACES, variant, setBlockSequence, getSessionPayload, studyId]
  );

  const handleStartConsent = async () => {
    if (sessionType !== 'prolific' && pilotIdInput && pilotIdInput.trim()) {
      handleSavePilotId(pilotIdInput.trim());
    }
    const nextStep = getNextExperimentStep('welcome', steps);
    if (!steps.enableConsent && sessionId) {
      await assignLatinSquareAndStartSession({ consent_given: false, consent_skipped: true });
    }
    updateUrlState(nextStep, nextStep === 'trials' ? 0 : undefined);
    triggerTransition(() => {
      if (nextStep === 'trials') setCurrentBlockIndex(0);
      setStep(nextStep);
    });
  };

  const handleConsentSubmit = async () => {
    if (!sessionId) return;

    const mouseTelemetry = getMouseTelemetry();

    if (steps.enableBotDetection) {
      // Honeypot check: If the hidden honeypot field was filled, this is an automated bot/script
      if (honeypotValue.trim() !== '') {
        await logDatabase('sessions', {
          ...getSessionPayload(),
          study_id: studyId,
          started_at: new Date().toISOString(),
          consent_given: false,
          status: 'disqualified',
          disqualification_reason: 'honeypot_triggered',
          mouse_telemetry: mouseTelemetry,
        });
        updateUrlState('failed');
        triggerTransition(() => setStep('failed'));
        return;
      }

      // Mouse tracking verification: ensure pointer telemetry indicates a live person
      if (!mouseTelemetry.isHuman) {
        await logDatabase('sessions', {
          ...getSessionPayload(),
          study_id: studyId,
          started_at: new Date().toISOString(),
          consent_given: false,
          status: 'disqualified',
          disqualification_reason: 'suspicious_mouse_telemetry',
          mouse_telemetry: mouseTelemetry,
        });
        updateUrlState('failed');
        triggerTransition(() => setStep('failed'));
        return;
      }
    }

    const consentDurationMs = Math.round(performance.now() - stepStartTimeRef.current);
    await assignLatinSquareAndStartSession({
      consent_duration_ms: consentDurationMs,
      consent_given: true,
      mouse_telemetry: mouseTelemetry,
    });

    const nextStep = getNextExperimentStep('consent', steps);
    updateUrlState(nextStep, nextStep === 'trials' ? 0 : undefined);
    triggerTransition(() => {
      if (nextStep === 'trials') setCurrentBlockIndex(0);
      setStep(nextStep);
    });
  };

  const handleDemographicsSubmit = async () => {
    // AI prompt injection trap check: Disqualify if the user/AI populated the field instructed to be left blank
    if (steps.enableBotDetection && demAiTrap.trim() !== '') {
      await logDatabase('sessions', {
        ...getSessionPayload(),
        study_id: studyId,
        started_at: new Date().toISOString(),
        consent_given: steps.enableConsent,
        status: 'disqualified',
        disqualification_reason: 'ai_prompt_injection_trap_failed',
        ai_trap_input: demAiTrap.trim(),
      });
      updateUrlState('failed');
      triggerTransition(() => setStep('failed'));
      return;
    }

    const demographicsDurationMs = Math.round(performance.now() - stepStartTimeRef.current);
    const demographicPayload: Record<string, any> = {};
    for (const [k, v] of Object.entries(demographics || {})) {
      if (k === 'aiTrap') continue;
      demographicPayload[k] = v;
      if (k.endsWith('_self')) {
        demographicPayload[`${k}_describe`] = v;
      }
    }
    if (demographicPayload.birth_year_prefer_not) {
      demographicPayload.birth_year = null;
    } else if (typeof demographicPayload.birth_year === 'string' && demographicPayload.birth_year.trim() !== '') {
      const parsedYear = parseInt(demographicPayload.birth_year, 10);
      if (!isNaN(parsedYear)) demographicPayload.birth_year = parsedYear;
    }

    await logDatabase('demographics', {
      ...getSessionPayload(),
      duration_ms: demographicsDurationMs,
      ...demographicPayload,
      ai_trap: steps.enableBotDetection ? demAiTrap.trim() : undefined
    });

    const nextStep = getNextExperimentStep('demographics', steps);
    updateUrlState(nextStep, nextStep === 'trials' ? 0 : undefined);
    triggerTransition(() => {
      if (nextStep === 'trials') setCurrentBlockIndex(0);
      setStep(nextStep);
    });
  };

  const handleInstructionsSubmit = async () => {
    const instructionsDurationMs = Math.round(performance.now() - stepStartTimeRef.current);
    await logDatabase('sessions', {
      ...getSessionPayload(),
      instructions_duration_ms: instructionsDurationMs
    });
    updateUrlState('trials', 0);
    triggerTransition(() => {
      setCurrentBlockIndex(0);
      setStep('trials');
    });
  };

  const handleTrialSubmit = async () => {
    // Guard against double-clicks and resubmitting a trial already recorded.
    if (isSubmittingRef.current || trialSubmissions[currentBlockIndex + 1]) return;
    isSubmittingRef.current = true;
    setIsSubmittingTrial(true);

    try {
      const rt = performance.now() - trialStartTime;

      const trialData = {
        ...trialAnswers,
        response_time_ms: Math.round(rt),
        hover_count: hoverCount
      };
      saveTrialSubmission(currentBlockIndex + 1, trialData);

      await logDatabase('trial_logs', {
        ...getSessionPayload(),
        trial_number: currentBlockIndex + 1,
        condition_name: currentConditionId,
        stimulus_id: currentFace.stimulusId,
        ...trialAnswers,
        response_time_ms: Math.round(rt),
        hover_count: hoverCount
      });

      const updatedSubmissions = {
        ...trialSubmissions,
        [currentBlockIndex + 1]: trialData
      };

      // Find the next unfilled trial index (0..totalTrials - 1)
      let nextUnfilledIndex: number | null = null;
      const totalTrials = blockSequence.length;

      // 1. Search forward from currentBlockIndex + 1 to totalTrials - 1
      for (let i = currentBlockIndex + 1; i < totalTrials; i++) {
        if (!updatedSubmissions[i + 1]) {
          nextUnfilledIndex = i;
          break;
        }
      }

      // 2. If no unfilled trial forward, wrap-around and search from 0 to currentBlockIndex - 1
      if (nextUnfilledIndex === null) {
        for (let i = 0; i < currentBlockIndex; i++) {
          if (!updatedSubmissions[i + 1]) {
            nextUnfilledIndex = i;
            break;
          }
        }
      }

      if (nextUnfilledIndex !== null) {
        updateUrlState('trials', nextUnfilledIndex);
        triggerTransition(() => {
          setCurrentBlockIndex(nextUnfilledIndex!);
        });
      } else {
        const nextStep = getNextExperimentStep('trials', steps);
        if (nextStep === 'complete') {
          await logDatabase('sessions', {
            ...getSessionPayload(),
            status: 'completed',
            completed_at: new Date().toISOString()
          });
        }
        updateUrlState(nextStep);
        triggerTransition(() => {
          stepStartTimeRef.current = performance.now();
          setStep(nextStep);
        });
      }
    } finally {
      isSubmittingRef.current = false;
      setIsSubmittingTrial(false);
    }
  };

  const handleCommentsSubmit = async () => {
    const commentsDurationMs = Math.round(performance.now() - stepStartTimeRef.current);
    await logDatabase('sessions', {
      ...getSessionPayload(),
      study_comments: studyComments.trim(),
      comments_duration_ms: commentsDurationMs,
      status: 'completed',
      completed_at: new Date().toISOString()
    });
    updateUrlState('complete');
    triggerTransition(() => setStep('complete'));
  };

  const handleRedirect = () => {
    window.location.href = PROLIFIC_CONFIG.getCompletionUrl();
  };

  const handleRestart = () => {
    resetExperiment();
    clearStoredSession();
    resetTrialForm();
    setConsentChecked(false);
    setHoneypotValue('');
    resetMouseTracking();
    updateUrlState('welcome');
    triggerTransition(() => {
      setStep('welcome');
    });
  };


  const { isValid: isTrialValid, missing: missingEvaluationFields } = useMemo(() => {
    return validateSurvey(activeQuestions, trialAnswers);
  }, [activeQuestions, trialAnswers]);

  if (isScreenTooSmall) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen w-screen bg-slate-50 p-6 text-center">
        <div className="max-w-md bg-white shadow-xl rounded-3xl p-10 border border-slate-200">
          <div className="text-amber-600 text-5xl mb-4">⚠️</div>
          <h2 className="text-2xl font-bold text-slate-800 mb-3">Screen Width Too Small</h2>
          <p className="text-slate-600 text-sm leading-relaxed">
            This online study requires a wider desktop browser view.
            Please maximize your browser window or switch to a desktop computer (minimum width {EXPERIMENT_META.minScreenWidthPx}px) to continue.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`w-screen min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center transition-opacity duration-200 ${isAnimating ? 'opacity-0' : 'opacity-100'}`}>

      {/* Welcome Screen (Forced Light Mode Split-Screen) */}
      {step === 'welcome' && (
        <div className="w-screen min-h-screen flex flex-col lg:flex-row bg-white">
          {/* Left panel (customizable markdown graphics/info) */}
          <div className="lg:w-[45%] bg-slate-100 flex flex-col justify-center items-center p-12 text-center border-b lg:border-b-0 lg:border-r border-slate-200">
            {renderMarkdown(introLeftMd, true)}
          </div>
          {/* Right panel (customizable markdown form/text) */}
          <div className="lg:w-[55%] flex items-center justify-center p-12 lg:p-20">
            <div className="max-w-xl w-full">
              <div className="mb-6 space-y-4">
                {renderMarkdown(introMd)}
              </div>

              {/* Session Information & Pilot ID Editor */}
              {sessionType === 'prolific' && (
                <div className="mb-8 p-5 bg-emerald-50/80 border border-emerald-200/90 rounded-2xl text-slate-800 shadow-sm">
                  <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm mb-3">
                    <span className="text-base">📋</span>
                    <span>This is the information we loaded for you from Prolific:</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs mb-3">
                    <div className="bg-white/90 p-3 rounded-xl border border-emerald-100 shadow-2xs">
                      <div className="text-slate-400 font-medium text-[10px] uppercase tracking-wider mb-0.5">Participant ID</div>
                      <div className="font-mono font-semibold text-slate-800 truncate" title={prolificPid || 'Not detected'}>
                        {prolificPid || '—'}
                      </div>
                    </div>
                    <div className="bg-white/90 p-3 rounded-xl border border-emerald-100 shadow-2xs">
                      <div className="text-slate-400 font-medium text-[10px] uppercase tracking-wider mb-0.5">Study ID</div>
                      <div className="font-mono font-semibold text-slate-800 truncate" title={studyId || 'Not detected'}>
                        {studyId || '—'}
                      </div>
                    </div>
                    <div className="bg-white/90 p-3 rounded-xl border border-emerald-100 shadow-2xs">
                      <div className="text-slate-400 font-medium text-[10px] uppercase tracking-wider mb-0.5">Session ID</div>
                      <div className="font-mono font-semibold text-slate-800 truncate" title={sessionId || 'Not detected'}>
                        {sessionId || '—'}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed m-0">
                    Your session is verified with Prolific. Once you complete all evaluations, your study completion will be credited automatically.
                  </p>
                </div>
              )}

              {(sessionType === 'pilot' || sessionType === 'local') && (() => {
                const isLocal = sessionType === 'local';
                const theme = isLocal
                  ? {
                      bg: 'bg-amber-50/80 border-amber-200/90',
                      title: 'Running in Local Developer Mode',
                      icon: '🛠️',
                      placeholder: 'LOCAL_DEV_PARTICIPANT',
                      btn: 'bg-amber-600 hover:bg-amber-700',
                      focusRing: 'focus:ring-amber-500',
                      desc: 'Edit your participant ID to test different Latin Square condition sequences.',
                    }
                  : {
                      bg: 'bg-indigo-50/80 border-indigo-200/90',
                      title: 'Pilot Evaluation Session',
                      icon: '🔬',
                      placeholder: 'e.g. PILOT_USER_A1B2 or custom name',
                      btn: 'bg-indigo-600 hover:bg-indigo-700',
                      focusRing: 'focus:ring-indigo-500',
                      desc: 'You can edit your Pilot ID above. This identifier tags your evaluation responses and generates your counterbalanced condition sequence.',
                    };

                return (
                  <div className={`mb-8 p-5 ${theme.bg} border rounded-2xl text-slate-800 shadow-sm`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                        <span className="text-base">{theme.icon}</span>
                        <span>{theme.title}</span>
                      </div>
                      {isLocal ? (
                        <a
                          href="?preview=true"
                          className="text-amber-900 bg-amber-200/60 hover:bg-amber-200 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition font-mono self-start sm:self-auto no-underline flex items-center gap-1 border border-amber-300"
                        >
                          🔧 Open Preview Dashboard
                        </a>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-200/60 text-indigo-800 px-2.5 py-0.5 rounded-full self-start sm:self-auto">
                          Pilot Mode
                        </span>
                      )}
                    </div>

                    <div className="mb-3">
                      <label htmlFor={isLocal ? "local-pid-input" : "pilot-id-input"} className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Participant / Pilot ID
                      </label>
                      <div className="flex gap-2">
                        <input
                          id={isLocal ? "local-pid-input" : "pilot-id-input"}
                          type="text"
                          value={pilotIdInput}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPilotIdInput(val);
                            if (val.trim()) {
                              handleSavePilotId(val.trim());
                            }
                          }}
                          onBlur={() => handleSavePilotId(pilotIdInput)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSavePilotId(pilotIdInput);
                          }}
                          placeholder={theme.placeholder}
                          className={`flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 ${theme.focusRing}`}
                        />
                        {pilotIdInput.trim() !== prolificPid && (
                          <button
                            type="button"
                            onClick={() => handleSavePilotId(pilotIdInput)}
                            className={`px-3 py-2 ${theme.btn} text-white rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer`}
                          >
                            Update ID
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] leading-relaxed m-0 opacity-90">{theme.desc}</p>
                  </div>
                );
              })()}

              <div>
                <Button onClick={handleStartConsent} size="large" overrides={{ BaseButton: { style: { width: '100%' } } }}>
                  {steps.enableConsent ? 'Continue to Consent' : 'Continue'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Consent Screen */}
      {step === 'consent' && (
        <div className="w-screen min-h-screen flex flex-col lg:flex-row bg-white">
          <div className="lg:w-[40%] bg-slate-100 flex flex-col justify-center p-12 lg:p-20 border-b lg:border-b-0 lg:border-r border-slate-200">
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-4">Informed Consent Form</h2>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Please review the following participant rights, anonymity conditions, and procedures before agreeing to join the study.
            </p>
            <div className="text-xs text-slate-500 border-l-2 border-indigo-500 pl-4 py-2">
              Participation is strictly anonymous and voluntary. You may withdraw at any time.
            </div>
          </div>
          <div className="lg:w-[60%] flex items-center justify-center p-12 lg:p-20">
            <div className="max-w-2xl w-full">
              <div
                ref={consentContainerRef}
                onScroll={handleConsentScroll}
                tabIndex={0}
                aria-label="Consent terms document"
                className="text-slate-600 space-y-2 mb-4 max-h-[380px] overflow-y-auto pr-4 bg-slate-50 rounded-2xl border border-slate-200 p-6 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-600/25 select-text"
              >
                {renderMarkdown(consentFormMd)}
              </div>

              {!hasScrolledToBottom ? (
                <div className="mb-6 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-4 py-2.5 flex items-center space-x-2 animate-pulse">
                  <span className="text-sm">⬇</span>
                  <span>Please scroll to the bottom of the consent document to enable agreement.</span>
                </div>
              ) : (
                <div className="mb-6 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-xl px-4 py-2.5 flex items-center space-x-2">
                  <span className="text-sm">✓</span>
                  <span>Consent document fully read. You may now check the box below to proceed.</span>
                </div>
              )}

              {/* Honeypot field for bot detection (controlled by STUDY_STEPS.enableBotDetection) */}
              {steps.enableBotDetection && (
                <div
                  style={{
                    position: 'absolute',
                    left: '-9999px',
                    top: '-9999px',
                    width: '1px',
                    height: '1px',
                    opacity: 0,
                    overflow: 'hidden',
                    pointerEvents: 'none'
                  }}
                  aria-hidden="true"
                >
                  <label htmlFor="consent_bot_field">Please leave this field empty</label>
                  <input
                    id="consent_bot_field"
                    type="text"
                    name="website_url"
                    value={honeypotValue}
                    onChange={e => setHoneypotValue(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    data-testid="consent-honeypot"
                  />
                </div>
              )}

              <div className="mb-8">
                <Checkbox
                  checked={consentChecked}
                  disabled={!hasScrolledToBottom}
                  onChange={e => setConsentChecked((e.target as HTMLInputElement).checked)}
                  overrides={{
                    Label: {
                      style: {
                        color: hasScrolledToBottom ? '#0f172a' : '#94a3b8',
                        fontSize: '14px',
                        cursor: hasScrolledToBottom ? 'pointer' : 'not-allowed'
                      }
                    },
                    Checkmark: {
                      style: ({ $checked, $disabled }: any) => ({
                        borderColor: $disabled ? '#e2e8f0' : $checked ? '#4f46e5' : '#94a3b8',
                        backgroundColor: $disabled ? '#f8fafc' : $checked ? '#4f46e5' : '#ffffff'
                      })
                    }
                  }}
                >
                  I confirm that I have read the consent form and agree to participate in this study.
                </Checkbox>
              </div>
              <div className="flex gap-4">
                <Button onClick={() => triggerTransition(() => setStep('welcome'))} kind="secondary">
                  Back
                </Button>
                <Button onClick={handleConsentSubmit} disabled={!consentChecked || !hasScrolledToBottom} overrides={{ BaseButton: { style: { flexGrow: 1 } } }}>
                  Accept & Continue
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Demographics Screen */}
      {step === 'demographics' && (
        <DemographicsStep
          values={demographics}
          onChange={setDemographicField}
          enableBotDetection={steps.enableBotDetection}
          aiTrapValue={demAiTrap}
          onAiTrapChange={setDemAiTrap}
          nextButtonLabel={steps.enableInstructions ? 'Next: Instructions' : 'Start Evaluations'}
          onSubmit={handleDemographicsSubmit}
        />
      )}

      {/* Instructions Screen */}
      {step === 'instructions' && (
        <div className="w-screen min-h-screen flex flex-col lg:flex-row bg-white">
          <div className="lg:w-[40%] bg-slate-100 flex flex-col justify-center p-12 lg:p-20 border-b lg:border-b-0 lg:border-r border-slate-200 text-center items-center">
            <div className="text-indigo-600 text-6xl mb-4">🧭</div>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Task Instructions</h2>
            <p className="text-slate-400 text-xs mt-2 tracking-widest uppercase">Evaluation Rules</p>
          </div>
          <div className="lg:w-[60%] flex items-center justify-center p-12 lg:p-20">
            <div className="max-w-xl w-full">
              <p className="text-slate-700 text-base leading-relaxed mb-6">
                You will evaluate {blockSequence.length || ROBOT_FACES.length} robot {((blockSequence.length || ROBOT_FACES.length) === 1 ? 'face' : 'faces')}, presented one at a time. Each face should be
                evaluated independently. There are no right or wrong answers; we are interested in your personal
                impressions.
              </p>

              <p className="text-slate-500 text-xs uppercase tracking-widest font-bold mb-3">For each face:</p>
              <div className="space-y-4 mb-8 text-sm">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                  <span className="text-indigo-600 font-extrabold">1.</span>
                  <p className="text-slate-600">
                    {POST_TRIAL_QUESTIONS.minInspectionTimeSeconds > 0
                      ? `Observe the face carefully. The questionnaire will unlock after ${POST_TRIAL_QUESTIONS.minInspectionTimeSeconds} seconds, and the face will remain visible while you respond.`
                      : 'Observe the face carefully. It will remain visible while you respond to the questions.'}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                  <span className="text-indigo-600 font-extrabold">2.</span>
                  <p className="text-slate-600">
                    Complete the evaluation questionnaire ({TRIAL_QUESTIONS.map((q) => q.title).join('; ')}).
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                  <span className="text-indigo-600 font-extrabold">3.</span>
                  <p className="text-slate-600">Submit your responses to proceed to the next face.</p>
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={handleInstructionsSubmit} size="large">
                  Start Evaluations
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Trials Loop */}
      {step === 'trials' && blockSequence.length > 0 && (
        <div className="w-screen h-screen flex flex-col lg:flex-row overflow-hidden bg-white">

          {/* Left Column: Fixed viewport */}
          <div
            className={`lg:w-[45%] h-full flex flex-col justify-center items-center p-8 relative border-b lg:border-b-0 lg:border-r transition-all duration-300
              ${currentCondition.spacingDensity === 'compact' ? 'bg-slate-50' : 'bg-slate-100'}
              ${currentCondition.spacingDensity === 'spacious' ? 'bg-slate-50/50' : ''}
              ${currentCondition.contrastRatio === 'high' ? 'border-slate-400 border-r-2' : 'border-slate-200'}
            `}
          >
            <div className="absolute top-6 left-6 px-3 py-1 bg-white border border-slate-200 text-slate-500 text-[10px] uppercase font-bold tracking-widest rounded-full shadow-sm">
              Stimulus Viewport
            </div>

            <div
              className={`p-10 border border-dashed rounded-3xl transition-all duration-300 flex items-center justify-center relative group
                ${currentCondition.spacingDensity === 'compact' ? 'p-4 gap-2 bg-white/60' : ''}
                ${currentCondition.spacingDensity === 'comfortable' ? 'p-10 gap-6 bg-white/80' : ''}
                ${currentCondition.spacingDensity === 'spacious' ? 'p-16 gap-12 bg-white' : ''}
                ${currentCondition.contrastRatio === 'high' ? 'border-slate-400 border-2' : 'border-slate-200'}
              `}
              onMouseEnter={incrementHoverCount}
            >
              {/* Guidelines overlay */}
              {currentCondition.showVisualGuides && (
                <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-indigo-500/30 rounded-3xl flex items-center justify-center opacity-40 group-hover:opacity-100 transition-opacity">
                  <div className="w-full h-px bg-indigo-500/40 absolute"></div>
                  <div className="h-full w-px bg-indigo-500/40 absolute"></div>
                </div>
              )}

              <div className="w-full h-full relative flex items-center justify-center">
                <div key={currentFace.stimulusId} className="w-full h-full">
                  <ViziJRobotFace
                    glbUrl={currentFace.glbUrl}
                    adjustments={currentFace.adjustments}
                    animationClamps={currentFace.animationClamps}
                    animationOffsets={currentFace.animationOffsets}
                    stimulusId={currentFace.stimulusId}
                    displayType={currentFace.displayType || 'paper_robot'}
                    canvasBgColor={currentFace.canvasBgColor}
                    defaultAnimationId={currentFace.defaultAnimationId}
                  />
                </div>
              </div>
            </div>

            <div className="absolute bottom-6 left-6 right-6 text-center text-base text-black-600 font-sans">
              If the space above is blank, please refresh.
            </div>
          </div>

          {/* Right Column: Scrollable survey panel */}
          <div className="lg:w-[55%] h-full flex flex-col bg-white border-l border-slate-200">

            <div className="px-8 py-5 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-indigo-600 font-bold block mb-1">
                  Evaluation Progress
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Robot Face {currentBlockIndex + 1} of {blockSequence.length}
                </h3>
              </div>
              <div className="px-3 py-1 bg-white border border-slate-200 text-slate-600 text-xs rounded-full uppercase font-mono shadow-sm">
                Trial {currentBlockIndex + 1} / {blockSequence.length}
              </div>
            </div>

            {isInspectionPeriodActive ? (
              <div className="flex-grow flex flex-col items-center justify-center p-12 text-center space-y-6 bg-slate-50 border-t border-slate-200 animate-fade-in">
                <div className="w-20 h-20 rounded-3xl bg-indigo-50 border-2 border-indigo-200 flex items-center justify-center text-indigo-600 font-extrabold text-3xl shadow-sm animate-pulse">
                  {inspectionTimeRemaining}s
                </div>
                <div className="space-y-2 max-w-sm">
                  <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
                    Observing 3D Robot Face
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Please inspect the robot face carefully. Evaluation questions will unlock automatically in {inspectionTimeRemaining} {inspectionTimeRemaining === 1 ? 'second' : 'seconds'}.
                  </p>
                </div>
                <div className="w-56 bg-slate-200 h-2 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="bg-indigo-600 h-full transition-all duration-1000 ease-linear"
                    style={{
                      width: `${((POST_TRIAL_QUESTIONS.minInspectionTimeSeconds - inspectionTimeRemaining + 1) / (POST_TRIAL_QUESTIONS.minInspectionTimeSeconds || 1)) * 100}%`
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div
                  ref={questionsContainerRef}
                  tabIndex={0}
                  aria-label="Evaluation form questions"
                  className="flex-grow overflow-y-auto px-8 py-8 space-y-6 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-600/25 animate-fade-in"
                >

                  <DynamicSurveyRenderer
                    questions={activeQuestions}
                    values={trialAnswers}
                    onChange={handleFieldChange}
                  />

                </div>

                <div className="px-8 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                  <div>
                    {!isTrialValid && missingEvaluationFields.length > 0 && (
                      <div className="px-3.5 py-2 bg-amber-50/90 border border-amber-200/90 text-amber-900 text-xs rounded-xl font-medium flex items-center gap-2 shadow-xs animate-fade-in">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 animate-pulse" />
                        <span>
                          <strong className="font-bold text-amber-950">Required:</strong> {missingEvaluationFields.join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                  <Button
                    onClick={handleTrialSubmit}
                    disabled={!isTrialValid || isSubmittingTrial || Boolean(trialSubmissions[currentBlockIndex + 1])}
                    size="large"
                  >
                    {isSubmittingTrial ? 'Submitting…' : 'Submit Evaluation'}
                  </Button>
                </div>
              </>
            )}

          </div>
        </div>
      )}

      {/* Final Study Comments Screen */}
      {step === 'comments' && (
        <div className="max-w-2xl w-full bg-white shadow-xl rounded-3xl p-10 border border-slate-200 m-6 animate-fade-in">
          <div className="mb-8">
            <span className="text-xs uppercase tracking-widest text-indigo-600 font-bold block mb-1">
              Final Step • Study Feedback
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              General Comments & Feedback
            </h2>
            <p className="text-slate-600 text-sm mt-2 leading-relaxed">
              Thank you for completing all {blockSequence.length || ROBOT_FACES.length} evaluations! Do you have any additional comments, observations, or feedback about this study or the robot faces you evaluated? (Optional)
            </p>
          </div>

          <div className="space-y-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Your Comments or Feedback
              </label>
              <Textarea
                value={studyComments}
                onChange={(e) => setStudyComments(e.target.value)}
                placeholder="Share any thoughts, observations, technical issues, or feedback here..."
                rows={5}
                overrides={{
                  Input: {
                    style: {
                      fontSize: '14px',
                      lineHeight: '1.6',
                      borderRadius: '16px'
                    }
                  }
                }}
              />
              <span className="text-[11px] text-slate-400 mt-1.5 block text-right">
                {studyComments.length} / 1000 characters
              </span>
            </div>

            <div className="pt-4 flex items-center justify-end border-t border-slate-100">
              <Button
                onClick={handleCommentsSubmit}
                size="large"
              >
                {studyComments.trim() ? 'Submit Comments & Finish' : 'Complete Study'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Completion Screen */}
      {step === 'complete' && (
        <div className="w-screen min-h-screen flex flex-col justify-center items-center bg-slate-100 p-6 text-center">
          <div className="max-w-xl w-full bg-white border border-slate-200 p-10 rounded-3xl shadow-2xl animate-fade-in">
            <div className="text-indigo-600 text-6xl mb-4">🎉</div>
            <div className="text-left text-slate-600 text-sm leading-relaxed mb-6 space-y-2">
              {renderMarkdown(debriefMd)}
            </div>

            {sessionType === 'prolific' ? (
              <div>
                <Button onClick={handleRedirect} size="large" overrides={{ BaseButton: { style: { width: '100%' } } }}>
                  Return to Prolific
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-xl border border-indigo-100">
                  🔬 Pilot/Local Session complete. Database writes have finalized.
                </div>
                <Button onClick={handleRestart} size="large" overrides={{ BaseButton: { style: { width: '100%' } } }}>
                  Restart Welcome Screen
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Failed / Ineligible Completion Screen */}
      {step === 'failed' && (
        <div className="w-screen min-h-screen flex flex-col justify-center items-center bg-slate-100 p-6 text-center">
          <div className="max-w-md bg-white border border-slate-200 p-10 rounded-3xl shadow-2xl animate-fade-in">
            <div className="text-amber-500 text-6xl mb-4">⚠️</div>
            <h2 className="text-3xl font-extrabold text-slate-900 mb-3">Study Ineligible</h2>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Sorry, you don&apos;t qualify for this study.
            </p>

            {sessionType === 'prolific' ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  Please return your submission on Prolific so that this study slot is made available to other participants.
                </p>
                <Button
                  onClick={() => {
                    window.location.href = PROLIFIC_CONFIG.getFailedCompletionUrl();
                  }}
                  size="large"
                  overrides={{ BaseButton: { style: { width: '100%' } } }}
                >
                  Return to Prolific
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-amber-50 text-amber-800 text-xs font-semibold rounded-xl border border-amber-200">
                  🔬 Honeypot verification triggered.
                </div>
                <Button onClick={handleRestart} size="large" overrides={{ BaseButton: { style: { width: '100%' } } }}>
                  Restart Welcome Screen
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
