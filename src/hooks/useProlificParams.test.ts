// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  useProlificParams,
  clearStoredSession,
  getStoredSession,
  saveStoredSession,
  updateStoredParticipantId
} from './useProlificParams';

describe('useProlificParams', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearStoredSession();
    window.history.replaceState({}, '', '/');
  });

  it('persists session credentials across re-mounts when URL query parameters are absent', () => {
    const { result, unmount } = renderHook(() => useProlificParams());
    const firstPid = result.current.prolificPid;
    const firstSessionId = result.current.sessionId;
    expect(firstPid).toBeTruthy();
    expect(firstSessionId).toBeTruthy();

    unmount();

    // Re-mount hook (simulating reload or component mount)
    const { result: reloadedResult } = renderHook(() => useProlificParams());
    expect(reloadedResult.current.prolificPid).toBe(firstPid);
    expect(reloadedResult.current.sessionId).toBe(firstSessionId);
  });

  it('prioritizes explicit Prolific URL query parameters and caches them', () => {
    window.history.replaceState({}, '', '/?PROLIFIC_PID=PROLIFIC_123&STUDY_ID=STUDY_ABC&SESSION_ID=SESS_XYZ');
    const { result } = renderHook(() => useProlificParams());
    
    expect(result.current.prolificPid).toBe('PROLIFIC_123');
    expect(result.current.studyId).toBe('STUDY_ABC');
    expect(result.current.sessionId).toBe('SESS_XYZ');
    expect(result.current.sessionType).toBe('prolific');

    const stored = getStoredSession();
    expect(stored?.prolificPid).toBe('PROLIFIC_123');
    expect(stored?.sessionId).toBe('SESS_XYZ');
  });

  it('clears stored session properly', () => {
    saveStoredSession({
      prolificPid: 'PID_TEST',
      studyId: 'STUDY_TEST',
      sessionId: 'SESS_TEST',
      sessionType: 'local'
    });
    expect(getStoredSession()?.prolificPid).toBe('PID_TEST');

    clearStoredSession();
    expect(getStoredSession()).toBeNull();
  });

  it('supports explicit pilot query parameters', () => {
    window.history.replaceState({}, '', '/?pilot=true&PILOT_ID=PILOT_TEST_USER_99');
    const { result } = renderHook(() => useProlificParams());

    expect(result.current.sessionType).toBe('pilot');
    expect(result.current.prolificPid).toBe('PILOT_TEST_USER_99');
  });

  it('updates stored participant ID via updateStoredParticipantId', () => {
    saveStoredSession({
      prolificPid: 'OLD_PID',
      studyId: 'STUDY_PILOT',
      sessionId: 'SESS_PILOT',
      sessionType: 'pilot'
    });

    updateStoredParticipantId('NEW_CUSTOM_PID');
    expect(getStoredSession()?.prolificPid).toBe('NEW_CUSTOM_PID');
  });
});
