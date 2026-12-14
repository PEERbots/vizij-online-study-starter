// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

vi.mock('../hooks/useProlificParams', () => ({
  useProlificParams: () => ({
    prolificPid: 'LOCAL_TEST',
    studyId: 'TEST_STUDY',
    sessionId: 'TEST_SESSION',
    sessionType: 'local',
  }),
  updateStoredParticipantId: vi.fn(),
  clearStoredSession: vi.fn(),
}));

vi.mock('../utils/firestoreClient', () => ({
  db: {},
  isFirestoreConfigured: () => false,
  logDatabase: vi.fn().mockResolvedValue('MOCK_DOC_ID'),
}));

vi.mock('@vizij/runtime-react', () => ({
  __esModule: true,
  default: {
    VizijRuntimeProvider: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    useVizijRuntime: () => ({ ready: true, loading: false, error: null, rootId: 'root', namespace: 'test' }),
  },
  VizijRuntimeProvider: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  useVizijRuntime: () => ({ ready: true, loading: false, error: null, rootId: 'root', namespace: 'test' }),
}));

vi.mock('@vizij/render', () => ({
  useVizijStore: () => ({ world: {} }),
  Vizij: () => <div data-testid="vizij" />, 
}));

import { ExperimentController } from './ExperimentController';
import { useExperimentStore } from '../store/useExperimentStore';

describe('ExperimentController render', () => {
  it('renders the trial panel without crashing when the screen is wide enough', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
    render(<ExperimentController />);
    expect(screen.getByText(/Continue to Consent/i)).toBeInTheDocument();
  });

  it('renders Prolific information card when sessionType is prolific', () => {
    useExperimentStore.setState({
      sessionType: 'prolific',
      prolificPid: 'PROLIFIC_USER_123',
      studyId: 'STUDY_XYZ',
      sessionId: 'SESSION_456',
      step: 'welcome'
    });
    render(<ExperimentController />);
    expect(screen.getByText(/This is the information we loaded for you from Prolific:/i)).toBeInTheDocument();
    expect(screen.getByText('PROLIFIC_USER_123')).toBeInTheDocument();
    expect(screen.getByText('STUDY_XYZ')).toBeInTheDocument();
    expect(screen.getByText('SESSION_456')).toBeInTheDocument();
  });

  it('renders editable Pilot ID input when sessionType is pilot', () => {
    useExperimentStore.setState({
      sessionType: 'pilot',
      prolificPid: 'PILOT_USER_DEFAULT',
      studyId: 'PILOT_TEST_STUDY',
      sessionId: 'PILOT_SESSION_1',
      step: 'welcome'
    });
    render(<ExperimentController />);
    expect(screen.getByText(/Pilot Evaluation Session/i)).toBeInTheDocument();
    const input = screen.getByLabelText(/Participant \/ Pilot ID/i) as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input.value).toBe('PILOT_USER_DEFAULT');
  });

  it('renders honeypot field hidden on the consent page', () => {
    useExperimentStore.setState({
      sessionType: 'local',
      step: 'consent'
    });
    render(<ExperimentController />);
    const honeypot = screen.getByTestId('consent-honeypot') as HTMLInputElement;
    expect(honeypot).toBeInTheDocument();
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.value).toBe('');
  });

  it('renders the failed completion page saying sorry you do not qualify for this study', () => {
    useExperimentStore.setState({
      sessionType: 'local',
      step: 'failed'
    });
    render(<ExperimentController />);
    expect(screen.getByText(/Study Ineligible/i)).toBeInTheDocument();
    expect(screen.getByText(/Sorry, you don't qualify for this study\./i)).toBeInTheDocument();
  });

  it('redirects to failed completion page if honeypot is filled on consent submit', async () => {
    useExperimentStore.setState({
      sessionType: 'local',
      sessionId: 'TEST_SESS_HONEYPOT',
      step: 'consent'
    });
    render(<ExperimentController />);

    const consentScrollContainer = screen.getByLabelText('Consent terms document');
    Object.defineProperty(consentScrollContainer, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(consentScrollContainer, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(consentScrollContainer, 'scrollTop', { value: 0, configurable: true });
    fireEvent.scroll(consentScrollContainer);

    const honeypot = screen.getByTestId('consent-honeypot');
    fireEvent.change(honeypot, { target: { value: 'bot_autofill_value' } });

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    const acceptBtn = screen.getByRole('button', { name: /Accept & Continue/i });
    expect(acceptBtn).not.toBeDisabled();

    fireEvent.click(acceptBtn);

    expect(await screen.findByText(/Study Ineligible/i)).toBeInTheDocument();
    expect(screen.getByText(/Sorry, you don't qualify for this study\./i)).toBeInTheDocument();
  });

  it('advances from welcome screen to consent screen on click', async () => {
    useExperimentStore.setState({
      sessionType: 'local',
      step: 'welcome'
    });
    render(<ExperimentController />);

    const continueBtn = screen.getByRole('button', { name: /Continue to Consent/i });
    expect(continueBtn).not.toBeDisabled();

    fireEvent.click(continueBtn);
    expect(await screen.findByText(/Informed Consent Form/i)).toBeInTheDocument();
  });

  it('redirects to failed completion page if mouse tracking detects automated webdriver bot', async () => {
    Object.defineProperty(window.navigator, 'webdriver', {
      value: true,
      configurable: true,
    });

    useExperimentStore.setState({
      sessionType: 'local',
      sessionId: 'TEST_SESS_BOT_MOUSE',
      step: 'consent'
    });
    render(<ExperimentController />);

    const consentScrollContainer = screen.getByLabelText('Consent terms document');
    Object.defineProperty(consentScrollContainer, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(consentScrollContainer, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(consentScrollContainer, 'scrollTop', { value: 0, configurable: true });
    fireEvent.scroll(consentScrollContainer);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    const acceptBtn = screen.getByRole('button', { name: /Accept & Continue/i });
    expect(acceptBtn).not.toBeDisabled();

    fireEvent.click(acceptBtn);

    expect(await screen.findByText(/Study Ineligible/i)).toBeInTheDocument();
    expect(screen.getByText(/Sorry, you don't qualify for this study\./i)).toBeInTheDocument();

    Object.defineProperty(window.navigator, 'webdriver', {
      value: false,
      configurable: true,
    });
  });

  it('renders AI trap question in demographics step when bot detection is enabled', () => {
    useExperimentStore.setState({
      sessionType: 'local',
      step: 'demographics'
    });
    render(<ExperimentController />);

    expect(screen.getByText(/Attention Check: Please leave this question blank\./i)).toBeInTheDocument();
    expect(screen.getByTestId('demographics-ai-trap')).toBeInTheDocument();
  });

  it('hides AI trap and honeypot when enableBotDetection is false', () => {
    useExperimentStore.setState({
      sessionType: 'local',
      step: 'demographics'
    });
    render(<ExperimentController stepOverrides={{ enableBotDetection: false }} />);
    expect(screen.queryByTestId('demographics-ai-trap')).not.toBeInTheDocument();

    cleanup();
    useExperimentStore.setState({
      sessionType: 'local',
      step: 'consent'
    });
    render(<ExperimentController stepOverrides={{ enableBotDetection: false }} />);
    expect(screen.queryByTestId('consent-honeypot')).not.toBeInTheDocument();
  });

  it('redirects to failed completion page if AI trap is filled on demographics submit', async () => {
    useExperimentStore.setState({
      sessionType: 'local',
      sessionId: 'TEST_SESS_AI_TRAP',
      step: 'demographics',
      demographics: {
        birth_year: '1995',
        gender: 'Man',
        race_ethnicity: 'White / Caucasian',
        education_level: "Bachelor's degree",
        robot_relationship: ['work_with_robots'],
        aiTrap: 'AI'
      }
    });
    render(<ExperimentController />);

    const nextBtn = screen.getByRole('button', { name: /Next: Instructions/i });
    expect(nextBtn).not.toBeDisabled();

    fireEvent.click(nextBtn);

    expect(await screen.findByText(/Study Ineligible/i)).toBeInTheDocument();
    expect(screen.getByText(/Sorry, you don't qualify for this study\./i)).toBeInTheDocument();
  });

  it('skips disabled steps via getNextExperimentStep', async () => {
    const { getNextExperimentStep } = await import('../utils/surveyUtils');

    expect(
      getNextExperimentStep('welcome', {
        enableConsent: false,
        enableDemographics: false,
        enableInstructions: false,
        enableComments: false,
        enableBotDetection: false,
      })
    ).toBe('trials');

    expect(
      getNextExperimentStep('consent', {
        enableConsent: true,
        enableDemographics: false,
        enableInstructions: true,
        enableComments: true,
        enableBotDetection: true,
      })
    ).toBe('instructions');

    expect(
      getNextExperimentStep('trials', {
        enableConsent: true,
        enableDemographics: true,
        enableInstructions: true,
        enableComments: false,
        enableBotDetection: true,
      })
    ).toBe('complete');
  });
});
