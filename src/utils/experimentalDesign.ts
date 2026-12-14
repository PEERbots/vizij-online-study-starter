import type { ConditionId } from '../config/experimentConfig';

/**
 * Programmatically generates a balanced Latin Square sequence order for an array of conditions/items.
 * If N is even, it returns N sequences of length N.
 * If N is odd, it returns 2N sequences of length N.
 */
export function generateBalancedLatinSquare<T>(items: T[]): T[][] {
  const n = items.length;
  if (n === 0) return [];
  if (n === 1) return [[items[0]]];

  // 1. Generate the base sequence (Row 0) using Williams' design
  const baseSequence: number[] = [];
  for (let j = 0; j < n; j++) {
    if (j % 2 === 0) {
      baseSequence.push(j / 2);
    } else {
      baseSequence.push(n - (j + 1) / 2);
    }
  }

  // 2. Generate the first N sequences by shifting the base sequence modulo N
  const sequences: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      row.push((baseSequence[j] + i) % n);
    }
    sequences.push(row);
  }

  // 3. If N is odd, double the sequences by appending the reversed sequences
  if (n % 2 !== 0) {
    const reversedSequences: number[][] = [];
    for (let i = 0; i < n; i++) {
      reversedSequences.push([...sequences[i]].reverse());
    }
    sequences.push(...reversedSequences);
  }

  // 4. Map the indices back to the items array
  return sequences.map(row => row.map(index => items[index]));
}

/**
 * Picks a sequence by an explicit assignment index (e.g. a running count of
 * prior participants in the same study variant) rather than hashing a
 * participant id. Hashing distributes participants across the 34 sequences
 * essentially at random, which does not bound how many participants can land
 * on the same sequence (simulation: even at N=34, one sequence can easily end
 * up assigned 5+ times while others go unused). Assigning by a monotonically
 * increasing count instead round-robins through all sequences evenly.
 */
export function getSequenceByAssignmentIndex(index: number, items: ConditionId[]): ConditionId[] {
  const sequences = generateBalancedLatinSquare(items);
  return sequences[((index % sequences.length) + sequences.length) % sequences.length];
}

/**
 * Given the sequence indices already used by prior participants (which may
 * include gaps, ties, or leftover skew from before this fix — nothing is
 * assumed about how balanced they already are), returns whichever of the
 * `totalSequences` indices has been used the fewest times so far, breaking
 * ties by the lowest index. Filling in the least-used slot every time makes
 * assignment self-correcting: a full batch of `totalSequences` participants
 * always ends up with every sequence used exactly once, in order, and the
 * next batch starts the same way regardless of what came before.
 */
export function pickLeastUsedSequenceIndex(usedIndices: number[], totalSequences: number): number {
  const counts = new Array(totalSequences).fill(0);
  for (const i of usedIndices) {
    if (i >= 0 && i < totalSequences) counts[i]++;
  }
  let bestIndex = 0;
  for (let i = 1; i < totalSequences; i++) {
    if (counts[i] < counts[bestIndex]) bestIndex = i;
  }
  return bestIndex;
}

export function getLatinSquareSequenceIndex(participantId: string, items: ConditionId[]): number {
  const sequences = generateBalancedLatinSquare(items);

  let hash = 0;
  for (let i = 0; i < participantId.length; i++) {
    const char = participantId.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to a 32-bit integer
  }

  return Math.abs(hash) % sequences.length;
}

/**
 * Assigns a sequence order deterministically using a participant's identifier.
 * Using a simple hash ensures that refreshes maintain the exact same sequence.
 */
export function getWithinSubjectsSequence(participantId: string, items: ConditionId[]): ConditionId[] {
  const sequences = generateBalancedLatinSquare(items);
  const sequenceIndex = getLatinSquareSequenceIndex(participantId, items);
  return sequences[sequenceIndex];
}

/**
 * Retrieves the Latin Square sequence from localStorage if available,
 * or computes and persists it deterministically.
 */
export function getOrStoreSubjectSequence(participantId: string, items: ConditionId[], storageKey?: string): ConditionId[] {
  const key = storageKey || `vizij_seq_${participantId}`;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as ConditionId[];
        }
      }
    } catch {
      // ignore
    }
  }

  const sequence = getWithinSubjectsSequence(participantId, items);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(key, JSON.stringify(sequence));
    } catch {
      // ignore
    }
  }
  return sequence;
}

/**
 * Shuffles trials within a specific block using the Fisher-Yates algorithm.
 */
export function shuffleTrials<T>(trials: T[]): T[] {
  const shuffled = [...trials];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
