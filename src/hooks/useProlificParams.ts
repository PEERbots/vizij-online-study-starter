// src/hooks/useProlificParams.ts
import { useEffect } from 'react';
import { useExperimentStore } from '../store/useExperimentStore';

export type SessionType = 'prolific' | 'local' | 'pilot';

export interface ProlificParams {
  prolificPid: string;
  studyId: string;
  sessionId: string;
  sessionType: SessionType;
}

export function getStoredSession(): ProlificParams | null {
  const state = useExperimentStore.getState();
  if (state && state.sessionId) {
    return {
      prolificPid: state.prolificPid,
      studyId: state.studyId,
      sessionId: state.sessionId,
      sessionType: state.sessionType,
    };
  }
  return null;
}

export function saveStoredSession(session: ProlificParams): void {
  useExperimentStore.getState().initSession(session);
}

export function clearStoredSession(): void {
  useExperimentStore.getState().resetExperiment();
}

export function updateStoredParticipantId(newPid: string): void {
  const trimmed = newPid.trim();
  if (!trimmed) return;
  useExperimentStore.getState().setParticipantId(trimmed);
}

export function resolveSessionParams(search: string, hostname: string): ProlificParams {
  const searchParams = new URLSearchParams(search);
  const pid =
    searchParams.get('PROLIFIC_PID') ||
    searchParams.get('prolific_pid') ||
    searchParams.get('prolificPid') ||
    searchParams.get('participant_id') ||
    searchParams.get('participantId');
  const study =
    searchParams.get('STUDY_ID') ||
    searchParams.get('study_id') ||
    searchParams.get('studyId');
  const session =
    searchParams.get('SESSION_ID') ||
    searchParams.get('session_id') ||
    searchParams.get('sessionId');
  const isPilotExplicit = 
    searchParams.get('pilot') === 'true' || 
    searchParams.has('pilot') || 
    searchParams.get('mode') === 'pilot' || 
    Boolean(searchParams.get('PILOT_ID'));
  const pilotIdParam = searchParams.get('PILOT_ID');

  if (pid || study || session) {
    return {
      prolificPid: pid || '',
      studyId: study || '',
      sessionId: session || `PROLIFIC_SESSION_${pid || Date.now()}`,
      sessionType: 'prolific'
    };
  }

  if (isPilotExplicit) {
    const existing = getStoredSession();
    if (existing && existing.sessionType === 'pilot' && !pilotIdParam) {
      return existing;
    }
    return {
      prolificPid: pilotIdParam || `PILOT_USER_${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
      studyId: 'PILOT_TEST_STUDY',
      sessionId: `PILOT_SESSION_${Date.now()}`,
      sessionType: 'pilot'
    };
  }

  // Check if we already have an active session in the store
  const existing = getStoredSession();
  if (existing && existing.sessionId) {
    return existing;
  }

  const isLocalHost = 
    hostname === 'localhost' || 
    hostname === '127.0.0.1' ||
    hostname.startsWith('192.168.');

  if (isLocalHost) {
    return {
      prolificPid: 'LOCAL_DEV_PARTICIPANT',
      studyId: 'LOCAL_DEV_STUDY',
      sessionId: `LOCAL_DEV_SESSION_${Date.now()}`,
      sessionType: 'local'
    };
  }

  // Deployed to production/hosting URL, but no Prolific query parameters -> Pilot Mode
  return {
    prolificPid: `PILOT_USER_${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
    studyId: 'PILOT_TEST_STUDY',
    sessionId: `PILOT_SESSION_${Date.now()}`,
    sessionType: 'pilot'
  };
}

export function useProlificParams(): ProlificParams {
  const prolificPid = useExperimentStore((s) => s.prolificPid);
  const studyId = useExperimentStore((s) => s.studyId);
  const sessionId = useExperimentStore((s) => s.sessionId);
  const sessionType = useExperimentStore((s) => s.sessionType);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const search = window.location.search;
    const searchParams = new URLSearchParams(search);
    const pid =
      searchParams.get('PROLIFIC_PID') ||
      searchParams.get('prolific_pid') ||
      searchParams.get('prolificPid') ||
      searchParams.get('participant_id') ||
      searchParams.get('participantId');
    const study =
      searchParams.get('STUDY_ID') ||
      searchParams.get('study_id') ||
      searchParams.get('studyId');
    const session =
      searchParams.get('SESSION_ID') ||
      searchParams.get('session_id') ||
      searchParams.get('sessionId');
    const isExplicit = pid || study || session || searchParams.has('pilot') || searchParams.has('PILOT_ID');

    const currentSessionId = useExperimentStore.getState().sessionId;
    if (!currentSessionId || isExplicit) {
      const resolved = resolveSessionParams(search, window.location.hostname);
      useExperimentStore.getState().initSession(resolved);
    }
  }, []);

  return { prolificPid, studyId, sessionId, sessionType };
}


