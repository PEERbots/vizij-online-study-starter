// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { generateBalancedLatinSquare } from './experimentalDesign';
import type { ConditionId } from '../config/experimentConfig';

describe('generateBalancedLatinSquare', () => {
  it('should handle empty array', () => {
    expect(generateBalancedLatinSquare([])).toEqual([]);
  });

  it('should handle single-element array', () => {
    expect(generateBalancedLatinSquare(['A'])).toEqual([['A']]);
  });

  it('should generate a valid balanced Latin Square for even N = 4', () => {
    const items = ['A', 'B', 'C', 'D'];
    const square = generateBalancedLatinSquare(items);

    // Should return N sequences of length N
    expect(square).toHaveLength(4);
    square.forEach(seq => {
      expect(seq).toHaveLength(4);
      // All items must be present in every sequence
      expect(new Set(seq).size).toBe(4);
    });

    // Check item positioning: each item must appear in each position (0 to N-1) exactly once
    for (let pos = 0; pos < 4; pos++) {
      const itemsAtPosition = square.map(seq => seq[pos]);
      expect(new Set(itemsAtPosition).size).toBe(4);
    }

    // Check transition balance: each item precedes every other item exactly once
    const transitions: Record<string, number> = {};
    square.forEach(seq => {
      for (let i = 0; i < seq.length - 1; i++) {
        const key = `${seq[i]}->${seq[i+1]}`;
        transitions[key] = (transitions[key] || 0) + 1;
      }
    });

    // All possible pairs (4 * 3 = 12 total pairs) should exist exactly once
    expect(Object.keys(transitions)).toHaveLength(12);
    Object.values(transitions).forEach(count => {
      expect(count).toBe(1);
    });
  });

  it('should generate a valid balanced Latin Square for odd N = 3', () => {
    const items = ['A', 'B', 'C'];
    const square = generateBalancedLatinSquare(items);

    // For odd N, we should get 2N sequences of length N
    expect(square).toHaveLength(6);
    square.forEach(seq => {
      expect(seq).toHaveLength(3);
      expect(new Set(seq).size).toBe(3);
    });

    // Check item positioning: each item must appear in each position (0 to N-1) exactly twice
    for (let pos = 0; pos < 3; pos++) {
      const itemsAtPosition = square.map(seq => seq[pos]);
      const occurrences = itemsAtPosition.reduce((acc, curr) => {
        acc[curr] = (acc[curr] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      
      Object.values(occurrences).forEach(count => {
        expect(count).toBe(2);
      });
    }

    // Check transition balance: each item precedes every other item exactly twice
    const transitions: Record<string, number> = {};
    square.forEach(seq => {
      for (let i = 0; i < seq.length - 1; i++) {
        const key = `${seq[i]}->${seq[i+1]}`;
        transitions[key] = (transitions[key] || 0) + 1;
      }
    });

    // All possible pairs (3 * 2 = 6 total pairs) should exist exactly twice
    expect(Object.keys(transitions)).toHaveLength(6);
    Object.values(transitions).forEach(count => {
      expect(count).toBe(2);
    });
  });

  it('should assign deterministic sequences for the same participant ID', async () => {
    const { getWithinSubjectsSequence, getLatinSquareSequenceIndex, getOrStoreSubjectSequence } = await import('./experimentalDesign');
    const { ROBOT_FACES } = await import('../config/conditionConfig');
    const conditionIds = ROBOT_FACES.map((f) => f.stimulusId as ConditionId);

    const pid = 'TEST_PARTICIPANT_123';
    const seqIndex1 = getLatinSquareSequenceIndex(pid, conditionIds);
    const seqIndex2 = getLatinSquareSequenceIndex(pid, conditionIds);
    expect(seqIndex1).toBe(seqIndex2);

    const seq1 = getWithinSubjectsSequence(pid, conditionIds);
    const seq2 = getWithinSubjectsSequence(pid, conditionIds);
    expect(seq1).toEqual(seq2);
    expect(seq1).toHaveLength(conditionIds.length);

    // Test getOrStoreSubjectSequence with localStorage mock/cleanup
    localStorage.clear();
    const storedSeq = getOrStoreSubjectSequence(pid, conditionIds);
    expect(storedSeq).toEqual(seq1);
    expect(localStorage.getItem(`vizij_seq_${pid}`)).toBe(JSON.stringify(seq1));
  });
});
