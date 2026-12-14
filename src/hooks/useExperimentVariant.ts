// src/hooks/useExperimentVariant.ts
import { useMemo } from 'react';
import type { ExperimentVariant } from '../config/conditionConfig';

/**
 * Reads which of the two parallel studies (static vs. dynamic/animated face
 * conditions) this session belongs to, preferring a clean `/a` (static) or
 * `/b` (dynamic) path segment (Firebase Hosting's wildcard rewrite in
 * firebase.json already sends every path to index.html, so no routing
 * library or server config is needed) and falling back to a `?variant=`
 * query param for links that can't use a path. Two separate Prolific study
 * links point at the same deployment, differing only in this path/param, so
 * participants land in the correct condition set without separate builds or
 * branches. Defaults to 'dynamic' so existing bookmarked/pilot links keep
 * working.
 *
 * Exposed as a plain function (not just a hook) so non-React code, like the
 * Zustand store, can resolve the variant without needing to be a component.
 */
export function getExperimentVariant(): ExperimentVariant {
  if (typeof window === 'undefined') return 'dynamic';
  const segments = window.location.pathname.toLowerCase().split('/').filter(Boolean);
  if (segments.includes('a')) return 'static';
  if (segments.includes('b')) return 'dynamic';
  const params = new URLSearchParams(window.location.search);
  return params.get('variant') === 'static' ? 'static' : 'dynamic';
}

export function useExperimentVariant(): ExperimentVariant {
  return useMemo(() => getExperimentVariant(), []);
}
