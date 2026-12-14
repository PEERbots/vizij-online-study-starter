#!/usr/bin/env node
/**
 * Exports a machine-readable JSON schema describing the study's conditions,
 * Likert scales, trial questions, and demographic fields from:
 *   - src/config/conditionConfig.ts
 *   - src/config/surveyConfig.ts
 *
 * Usage:
 *   node scripts/export-survey-schema.mjs [outputPath]
 *
 * Default output path: analysis/survey_schema.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as nodeModule from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function titleCaseFromId(id) {
  return String(id)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Strips TypeScript syntax and relative imports/re-exports from a config file
 * so it can be dynamically imported in plain Node.js with zero build step.
 */
async function loadTsConfigModule(absolutePath) {
  let source = await fs.readFile(absolutePath, 'utf8');

  // Remove relative import/re-export statements (types or browser-only helpers)
  source = source
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+\*\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Guard Vite's import.meta.env inside getters
    .replace(/import\.meta\.env/g, '(globalThis.__VITE_ENV__ || {})');

  let jsCode;
  if (typeof nodeModule.stripTypeScriptTypes === 'function') {
    jsCode = nodeModule.stripTypeScriptTypes(source, { mode: 'strip' });
  } else {
    // Fallback for Node < 22.6: use local TypeScript compiler if installed
    const ts = await import('typescript');
    jsCode = ts.default.transpileModule(source, {
      compilerOptions: {
        module: ts.default.ModuleKind.ESNext,
        target: ts.default.ScriptTarget.ES2022,
      },
    }).outputText;
  }

  const dataUrl = `data:text/javascript;base64,${Buffer.from(jsCode, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function normalizeQuestion(q) {
  const id = q.id || q.key;
  const base = {
    id,
    type: q.type,
    title: q.title,
    ...(q.description ? { description: q.description } : {}),
    required: q.required !== false,
  };

  if (q.type === 'likert_group') {
    return {
      ...base,
      randomizeItems: Boolean(q.randomizeItems),
      items: (q.items || []).map((item) => {
        const itemId = item.id || item.key;
        return {
          id: itemId,
          label: item.label || titleCaseFromId(itemId),
          leftAnchor: item.leftAnchor,
          rightAnchor: item.rightAnchor,
          min: item.min ?? 1,
          max: item.max ?? 5,
          step: item.step ?? 1,
        };
      }),
    };
  }

  if (q.type === 'likert') {
    return {
      ...base,
      label: q.title || titleCaseFromId(id),
      leftAnchor: q.leftAnchor,
      rightAnchor: q.rightAnchor,
      min: q.min ?? 1,
      max: q.max ?? 5,
      step: q.step ?? 1,
    };
  }

  if (q.type === 'radio') {
    return {
      ...base,
      options: (q.options || []).map((o) => ({ value: o.value, label: o.label })),
      ...(q.allowSelfDescribe
        ? {
            allowSelfDescribe: true,
            selfDescribeValue: q.selfDescribeValue || 'self-describe',
          }
        : {}),
    };
  }

  if (q.type === 'checkbox_group') {
    return {
      ...base,
      options: (q.options || []).map((o) => ({ value: o.value, label: o.label })),
      ...(q.noneOptionValue ? { noneOptionValue: q.noneOptionValue } : {}),
    };
  }

  // text / textarea
  return {
    ...base,
    ...(q.placeholder ? { placeholder: q.placeholder } : {}),
    ...(q.minLength !== undefined ? { minLength: q.minLength } : {}),
    ...(q.maxLength !== undefined ? { maxLength: q.maxLength } : {}),
    ...(q.preferNotToAnswerLabel ? { preferNotToAnswerLabel: q.preferNotToAnswerLabel } : {}),
  };
}

function extractLikertScales(trialQuestions) {
  const scales = [];
  for (const q of trialQuestions) {
    if (q.type === 'likert_group' && Array.isArray(q.items)) {
      for (const item of q.items) {
        scales.push({
          id: item.id,
          label: item.label || titleCaseFromId(item.id),
          leftAnchor: item.leftAnchor,
          rightAnchor: item.rightAnchor,
          min: item.min ?? 1,
          max: item.max ?? 5,
          step: item.step ?? 1,
          groupId: q.id,
        });
      }
    } else if (q.type === 'likert') {
      scales.push({
        id: q.id,
        label: q.label || q.title || titleCaseFromId(q.id),
        leftAnchor: q.leftAnchor,
        rightAnchor: q.rightAnchor,
        min: q.min ?? 1,
        max: q.max ?? 5,
        step: q.step ?? 1,
      });
    }
  }
  return scales;
}

export async function buildSurveySchema() {
  const conditionConfigPath = path.join(REPO_ROOT, 'src', 'config', 'conditionConfig.ts');
  const surveyConfigPath = path.join(REPO_ROOT, 'src', 'config', 'surveyConfig.ts');

  const conditionMod = await loadTsConfigModule(conditionConfigPath);
  const surveyMod = await loadTsConfigModule(surveyConfigPath);

  const meta = conditionMod.EXPERIMENT_META || {};
  const faces = conditionMod.ROBOT_FACES || conditionMod.STARTER_ROBOT_FACES || [];
  const rawTrialQuestions = surveyMod.TRIAL_QUESTIONS || [];
  const rawDemographicQuestions = surveyMod.DEMOGRAPHIC_QUESTIONS || [];

  const conditions = faces.map((face) => ({
    id: face.stimulusId,
    label: face.label || titleCaseFromId(face.stimulusId),
    ...(face.description ? { description: face.description } : {}),
    glbUrl: face.glbUrl,
    animated: Boolean(face.defaultAnimationId),
    defaultAnimationId: face.defaultAnimationId ?? null,
    displayType: face.displayType ?? 'paper_robot',
  }));

  const baselineConditionId =
    meta.baselineConditionId && conditions.some((c) => c.id === meta.baselineConditionId)
      ? meta.baselineConditionId
      : conditions[0]?.id ?? null;

  const trialQuestions = rawTrialQuestions.map(normalizeQuestion);
  const demographicQuestions = rawDemographicQuestions.map(normalizeQuestion);
  const likertScales = extractLikertScales(trialQuestions);

  return {
    schemaVersion: 1,
    study: {
      studyId: meta.studyId || 'online_study',
      studyTitle: meta.studyTitle || 'Online 3D Robot Face Study',
      estimatedDurationMinutes: meta.estimatedDurationMinutes ?? 10,
      baselineConditionId,
      steps: meta.steps || conditionMod.STUDY_STEPS || {},
    },
    variants: [{ id: 'default', label: 'All Participants' }],
    conditions,
    likertScales,
    trialQuestions,
    demographicFields: demographicQuestions,
    demographicQuestions,
  };
}

async function main() {
  const outputArg = process.argv[2];
  const outputPath = outputArg
    ? path.resolve(process.cwd(), outputArg)
    : path.join(REPO_ROOT, 'analysis', 'survey_schema.json');

  const schema = await buildSurveySchema();
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(schema, null, 2)}\n`, 'utf8');

  const relPath = path.relative(REPO_ROOT, outputPath) || outputPath;
  console.log(
    `Exported survey schema -> ${relPath} ` +
      `(${schema.conditions.length} conditions, ${schema.likertScales.length} Likert scales, ` +
      `${schema.trialQuestions.length} trial questions, ${schema.demographicQuestions.length} demographic fields)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('Failed to export survey schema:', err);
    process.exit(1);
  });
}
