import React, { useCallback } from 'react';
import { RadioGroup, Radio } from 'baseui/radio';
import { Textarea } from 'baseui/textarea';
import { Input } from 'baseui/input';
import { Checkbox } from 'baseui/checkbox';
import type { SurveyQuestionConfig } from '../types/survey';

interface DynamicSurveyRendererProps {
  questions: SurveyQuestionConfig[];
  values: Record<string, any>;
  onChange: (fieldId: string, value: any) => void;
  disabled?: boolean;
}

export const DynamicSurveyRenderer: React.FC<DynamicSurveyRendererProps> = ({
  questions,
  values,
  onChange,
  disabled = false
}) => {
  const handleCheckboxToggle = useCallback(
    (fieldId: string, optValue: string, noneValue?: string) => {
      const currentList: string[] = Array.isArray(values[fieldId]) ? values[fieldId] : [];
      let updatedList: string[];

      if (noneValue && optValue === noneValue) {
        updatedList = currentList.includes(noneValue) ? [] : [noneValue];
      } else {
        const withoutNone = noneValue ? currentList.filter(v => v !== noneValue) : currentList;
        if (withoutNone.includes(optValue)) {
          updatedList = withoutNone.filter(v => v !== optValue);
        } else {
          updatedList = [...withoutNone, optValue];
        }
      }

      onChange(fieldId, updatedList);
    },
    [values, onChange]
  );

  return (
    <div className="space-y-6">
      {questions.map((q) => {
        const fieldId = q.id || q.key!;
        const currentValue = values[fieldId];

        // 1. Likert Group Question (Unified card with multiple scale rows)
        if (q.type === 'likert_group') {
          return (
            <fieldset
              key={fieldId}
              className="bg-slate-50 rounded-3xl border border-slate-200 overflow-hidden divide-y divide-slate-200 shadow-sm"
            >
              <legend className="sr-only">{q.title}</legend>
              <div className="px-6 py-4 bg-slate-100/50 border-b border-slate-200">
                <h4 className="text-sm font-bold text-slate-800">{q.title}</h4>
                {q.description && (
                  <p className="text-xs text-slate-500 mt-0.5">{q.description}</p>
                )}
              </div>
              {q.items.map((item) => {
                const itemKey = item.id || item.key!;
                const itemValue = values[itemKey];
                const min = item.min ?? 1;
                const max = item.max ?? 5;
                const step = item.step ?? 1;
                const points: number[] = [];
                for (let p = min; p <= max; p += step) {
                  points.push(p);
                }

                return (
                  <div
                    key={itemKey}
                    role="radiogroup"
                    aria-label={`Rate from ${item.leftAnchor} to ${item.rightAnchor}`}
                    className="p-6 transition-all hover:bg-white focus-within:bg-indigo-50/10 flex items-center justify-between gap-4"
                  >
                    <span className="text-xs font-semibold text-slate-700 w-28 text-left leading-tight">
                      {item.leftAnchor}
                    </span>

                    <div className="flex items-center gap-4">
                      {points.map((num) => {
                        const isSelected = itemValue === num;
                        return (
                          <label
                            key={num}
                            className={`relative flex items-center justify-center w-10 h-10 rounded-full border cursor-pointer transition-all focus-within:ring-2 focus-within:ring-indigo-600 focus-within:ring-offset-2
                              ${isSelected
                                ? 'bg-indigo-600 border-indigo-600 text-white font-extrabold scale-105 shadow-md shadow-indigo-600/30'
                                : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-300'
                              }
                            `}
                          >
                            <input
                              type="radio"
                              name={itemKey}
                              value={num}
                              checked={isSelected}
                              disabled={disabled}
                              onChange={() => onChange(itemKey, num)}
                              className="sr-only"
                            />
                            <span className="text-sm">{num}</span>
                          </label>
                        );
                      })}
                    </div>

                    <span className="text-xs font-semibold text-slate-700 w-28 text-right leading-tight">
                      {item.rightAnchor}
                    </span>
                  </div>
                );
              })}
            </fieldset>
          );
        }

        // 2. Standalone Likert Scale Question
        if (q.type === 'likert') {
          const min = q.min ?? 1;
          const max = q.max ?? 5;
          const step = q.step ?? 1;
          const points: number[] = [];
          for (let p = min; p <= max; p += step) {
            points.push(p);
          }

          return (
            <div key={fieldId} className="bg-slate-50 p-6 rounded-2xl border border-slate-200 shadow-sm">
              <span className="block font-bold text-slate-900 mb-1">{q.title}</span>
              {q.description && <span className="text-xs text-slate-500 block mb-4">{q.description}</span>}

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-slate-700 w-28 text-left leading-tight">
                  {q.leftAnchor}
                </span>

                <div className="flex items-center gap-4">
                  {points.map((num) => {
                    const isSelected = currentValue === num;
                    return (
                      <label
                        key={num}
                        className={`relative flex items-center justify-center w-10 h-10 rounded-full border cursor-pointer transition-all focus-within:ring-2 focus-within:ring-indigo-600 focus-within:ring-offset-2
                          ${isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white font-extrabold scale-105 shadow-md shadow-indigo-600/30'
                            : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-300'
                          }
                        `}
                      >
                        <input
                          type="radio"
                          name={fieldId}
                          value={num}
                          checked={isSelected}
                          disabled={disabled}
                          onChange={() => onChange(fieldId, num)}
                          className="sr-only"
                        />
                        <span className="text-sm">{num}</span>
                      </label>
                    );
                  })}
                </div>

                <span className="text-xs font-semibold text-slate-700 w-28 text-right leading-tight">
                  {q.rightAnchor}
                </span>
              </div>
            </div>
          );
        }

        // 3. Multi-line Textarea Question
        if (q.type === 'textarea') {
          return (
            <div key={fieldId} className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
              <label htmlFor={`survey-textarea-${fieldId}`} className="block font-bold text-slate-900 mb-1">
                {q.title}
              </label>
              {q.description && (
                <span className="text-xs text-slate-500 block mb-3">{q.description}</span>
              )}
              <Textarea
                id={`survey-textarea-${fieldId}`}
                value={typeof currentValue === 'string' ? currentValue : ''}
                onChange={(e) => onChange(fieldId, (e.target as HTMLTextAreaElement).value)}
                placeholder={q.placeholder || 'Please provide your explanation...'}
                rows={q.rows || 3}
                disabled={disabled}
                overrides={{
                  InputContainer: { style: { backgroundColor: '#ffffff', border: '1px solid #cbd5e1' } },
                  Input: { style: { color: '#0f172a' } }
                }}
              />
            </div>
          );
        }

        // 4. Single-line Text Input Question
        if (q.type === 'text') {
          const preferNotKey = `${fieldId}_prefer_not`;
          const isPreferNot = Boolean(q.preferNotToAnswerLabel && values[preferNotKey]);

          return (
            <div key={fieldId} className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
              <label htmlFor={`survey-input-${fieldId}`} className="block font-bold text-slate-900 mb-1">
                {q.title}
              </label>
              {q.description && (
                <span className="text-xs text-slate-500 block mb-3">{q.description}</span>
              )}
              <Input
                id={`survey-input-${fieldId}`}
                value={isPreferNot ? '' : (typeof currentValue === 'string' ? currentValue : '')}
                onChange={(e) => {
                  const raw = (e.target as HTMLInputElement).value;
                  const next = q.maxLength ? raw.slice(0, q.maxLength) : raw;
                  onChange(fieldId, next);
                }}
                placeholder={isPreferNot ? `${q.preferNotToAnswerLabel} selected` : (q.placeholder || 'Enter text...')}
                disabled={disabled || isPreferNot}
                overrides={{
                  InputContainer: { style: { backgroundColor: isPreferNot ? '#f1f5f9' : '#ffffff', border: '1px solid #cbd5e1' } },
                  Input: { style: { color: isPreferNot ? '#94a3b8' : '#0f172a' } }
                }}
              />
              {q.preferNotToAnswerLabel && (
                <div className="mt-3">
                  <Checkbox
                    checked={isPreferNot}
                    disabled={disabled}
                    onChange={(e) => {
                      const checked = (e.target as HTMLInputElement).checked;
                      onChange(preferNotKey, checked);
                      if (checked) onChange(fieldId, '');
                    }}
                  >
                    <span className="text-sm text-slate-700 font-medium">{q.preferNotToAnswerLabel}</span>
                  </Checkbox>
                </div>
              )}
            </div>
          );
        }

        // 5. Radio Button Selection (Single Choice with optional Self-Describe)
        if (q.type === 'radio') {
          const selfKey = `${fieldId}_self`;
          const isSelfSelected = currentValue === (q.selfDescribeValue || 'self-describe');

          return (
            <div key={fieldId} className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
              <span className="block font-bold text-slate-900 mb-1">{q.title}</span>
              {q.description && (
                <span className="text-xs text-slate-500 block mb-3">{q.description}</span>
              )}
              <RadioGroup
                value={typeof currentValue === 'string' ? currentValue : ''}
                onChange={(e) => onChange(fieldId, (e.target as HTMLInputElement).value)}
                disabled={disabled}
                overrides={{
                  RadioGroupRoot: { style: { display: 'flex', flexDirection: 'column', gap: '8px' } }
                }}
              >
                {q.options.map((opt) => (
                  <Radio
                    key={opt.value}
                    value={opt.value}
                    overrides={{
                      Label: { style: { color: '#0f172a' } },
                      RadioMarkInner: { style: { backgroundColor: '#4f46e5' } },
                      RadioMarkOuter: { style: { borderColor: '#94a3b8' } }
                    }}
                  >
                    {opt.label}
                  </Radio>
                ))}
              </RadioGroup>

              {q.allowSelfDescribe && isSelfSelected && (
                <div className="mt-3 pl-8">
                  <Input
                    placeholder="Please specify..."
                    value={typeof values[selfKey] === 'string' ? values[selfKey] : ''}
                    onChange={(e) => onChange(selfKey, (e.target as HTMLInputElement).value)}
                    disabled={disabled}
                    overrides={{
                      InputContainer: { style: { backgroundColor: '#ffffff', border: '1px solid #cbd5e1' } },
                      Input: { style: { color: '#0f172a' } }
                    }}
                  />
                </div>
              )}
            </div>
          );
        }

        // 6. Checkbox Group (Multi-select with optional exclusive "None" option)
        if (q.type === 'checkbox_group') {
          const selectedValues: string[] = Array.isArray(currentValue) ? currentValue : [];

          return (
            <fieldset key={fieldId} className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
              <legend className="block font-bold text-slate-900 mb-1">{q.title}</legend>
              {q.description && (
                <span className="text-xs text-slate-600 block mb-3">{q.description}</span>
              )}
              <div className="space-y-3">
                {q.options.map((opt) => {
                  const isChecked = selectedValues.includes(opt.value);
                  return (
                    <Checkbox
                      key={opt.value}
                      checked={isChecked}
                      disabled={disabled}
                      onChange={() => handleCheckboxToggle(fieldId, opt.value, q.noneOptionValue)}
                      overrides={{
                        Label: { style: { color: '#0f172a' } },
                        Checkmark: { style: { borderColor: '#94a3b8' } }
                      }}
                    >
                      {opt.label}
                    </Checkbox>
                  );
                })}
              </div>
            </fieldset>
          );
        }

        return null;
      })}
    </div>
  );
};
