// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { DynamicSurveyRenderer } from './DynamicSurveyRenderer';
import type { SurveyQuestionConfig } from '../types/survey';

describe('DynamicSurveyRenderer', () => {
  afterEach(() => {
    cleanup();
  });

  const sampleQuestions: SurveyQuestionConfig[] = [
    {
      id: 'ratings_group',
      type: 'likert_group',
      title: 'Q1. Please rate this robot along these scales:',
      items: [
        { id: 'warmth', leftAnchor: 'Cold', rightAnchor: 'Warm', min: 1, max: 5 },
        { id: 'speed', leftAnchor: 'Slow', rightAnchor: 'Fast', min: 1, max: 5 }
      ]
    },
    {
      id: 'notes',
      type: 'textarea',
      title: 'Q2. Notes',
      placeholder: 'Type notes here...'
    },
    {
      id: 'name',
      type: 'text',
      title: 'Q3. Name',
      placeholder: 'Enter name...'
    },
    {
      id: 'roles',
      type: 'checkbox_group',
      title: 'Q4. Roles',
      options: [
        { value: 'guide', label: 'Tour Guide' },
        { value: 'companion', label: 'Companion' },
        { value: 'none', label: 'None of the above' }
      ],
      noneOptionValue: 'none'
    }
  ];

  it('renders all question titles, descriptions, and input controls including likert_group', () => {
    const values = { warmth: null, speed: null, notes: '', name: '', roles: [] };
    const onChange = vi.fn();

    render(
      <DynamicSurveyRenderer
        questions={sampleQuestions}
        values={values}
        onChange={onChange}
      />
    );

    expect(screen.getByRole('heading', { name: 'Q1. Please rate this robot along these scales:' })).toBeInTheDocument();
    expect(screen.getByText('Cold')).toBeInTheDocument();
    expect(screen.getByText('Warm')).toBeInTheDocument();
    expect(screen.getByText('Slow')).toBeInTheDocument();
    expect(screen.getByText('Fast')).toBeInTheDocument();
    expect(screen.getByText('Q2. Notes')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Type notes here...')).toBeInTheDocument();
    expect(screen.getByText('Q3. Name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter name...')).toBeInTheDocument();
    expect(screen.getByText('Q4. Roles')).toBeInTheDocument();
    expect(screen.getByText('Tour Guide')).toBeInTheDocument();
    expect(screen.getByText('None of the above')).toBeInTheDocument();
  }, 15000);

  it('calls onChange when rating a scale inside likert_group', () => {
    const values = { warmth: null, speed: null, notes: '', name: '', roles: [] };
    const onChange = vi.fn();

    render(
      <DynamicSurveyRenderer
        questions={sampleQuestions}
        values={values}
        onChange={onChange}
      />
    );

    // Click '4' on the warmth scale radio
    const warmthGroup = screen.getByRole('radiogroup', { name: /Rate from Cold to Warm/i });
    const radio4 = warmthGroup.querySelector('input[value="4"]') as HTMLInputElement;
    expect(radio4).toBeInTheDocument();
    fireEvent.click(radio4);
    expect(onChange).toHaveBeenCalledWith('warmth', 4);
  });

  it('calls onChange when typing into text or textarea inputs', () => {
    const values = { warmth: null, speed: null, notes: '', name: '', roles: [] };
    const onChange = vi.fn();

    render(
      <DynamicSurveyRenderer
        questions={sampleQuestions}
        values={values}
        onChange={onChange}
      />
    );

    const textInput = screen.getByPlaceholderText('Enter name...');
    fireEvent.change(textInput, { target: { value: 'Sparky' } });
    expect(onChange).toHaveBeenCalledWith('name', 'Sparky');

    const textarea = screen.getByPlaceholderText('Type notes here...');
    fireEvent.change(textarea, { target: { value: 'Great robot face' } });
    expect(onChange).toHaveBeenCalledWith('notes', 'Great robot face');
  });

  it('handles checkbox group selection and none-of-the-above exclusion', () => {
    const values = { warmth: null, speed: null, notes: '', name: '', roles: ['guide'] };
    const onChange = vi.fn();

    render(
      <DynamicSurveyRenderer
        questions={sampleQuestions}
        values={values}
        onChange={onChange}
      />
    );

    // Clicking "None of the above" should deselect "guide" and select only "none"
    const noneLabel = screen.getByText('None of the above');
    fireEvent.click(noneLabel);
    expect(onChange).toHaveBeenCalledWith('roles', ['none']);
  });
});
