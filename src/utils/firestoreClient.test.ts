import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isFirestoreConfigured, db, cleanFirestorePayload } from './firestoreClient';

describe('firestoreClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exports valid firestore instance db', () => {
    expect(db).toBeDefined();
    expect(typeof db).toBe('object');
  });

  it('correctly evaluates isFirestoreConfigured()', () => {
    const configured = isFirestoreConfigured();
    expect(typeof configured).toBe('boolean');
  });

  it('strips undefined fields recursively from payload', () => {
    const raw = {
      session_id: 'test_123',
      pilot_id: undefined,
      prolific_pid: 'PID_ABC',
      nested: {
        keep: 'value',
        remove: undefined,
      },
      list: [1, undefined, 'item'],
      nullField: null,
      numberField: 0,
      boolField: false,
    };

    const cleaned = cleanFirestorePayload(raw);

    expect(cleaned).toEqual({
      session_id: 'test_123',
      prolific_pid: 'PID_ABC',
      nested: {
        keep: 'value',
      },
      list: [1, undefined, 'item'],
      nullField: null,
      numberField: 0,
      boolField: false,
    });
    expect('pilot_id' in cleaned).toBe(false);
    expect('remove' in cleaned.nested).toBe(false);
  });

  it('preserves FieldValue and serverTimestamp sentinels without decomposing them', async () => {
    const { serverTimestamp, FieldValue } = await import('firebase/firestore');
    const sentinel = serverTimestamp();

    const payload = {
      session_id: 'test_sentinel',
      created_at: sentinel,
      nested: {
        ts: sentinel,
      },
      undefinedField: undefined,
    };

    const cleaned = cleanFirestorePayload(payload);
    expect(cleaned.created_at).toBe(sentinel);
    expect(cleaned.nested.ts).toBe(sentinel);
    expect(cleaned.created_at instanceof FieldValue).toBe(true);
    expect('undefinedField' in cleaned).toBe(false);
  });
});

