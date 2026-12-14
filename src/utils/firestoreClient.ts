import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, doc, setDoc, collection, addDoc, serverTimestamp, query, where, getDocs, FieldValue, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

/**
 * Returns true if Firebase/Firestore environment variables are configured with valid values.
 */
export function isFirestoreConfigured(): boolean {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;

  if (!apiKey || !projectId) return false;
  if (
    apiKey === 'your-api-key' ||
    projectId === 'your-project-id' ||
    projectId === 'your-firebase-project-id'
  ) {
    return false;
  }

  return true;
}

// Initialize Firebase App singleton safely
const app: FirebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Cloud Firestore singleton
export const db: Firestore = getFirestore(app);

/**
 * Recursively strips keys with undefined values because Firestore rejects objects containing undefined.
 * Preserves Date, Firestore Timestamp, and FieldValue sentinels (like serverTimestamp()).
 */
export function cleanFirestorePayload<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(cleanFirestorePayload) as unknown as T;
  }
  if (
    obj instanceof Date ||
    obj instanceof FieldValue ||
    typeof (obj as any).toMillis === 'function' ||
    (obj as any)?._methodName !== undefined
  ) {
    return obj;
  }
  const cleaned: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      cleaned[key] = cleanFirestorePayload(val);
    }
  }
  return cleaned as T;
}

/**
 * Returns the Latin Square sequence index (0-33) recorded on every real
 * (non-disqualified) session collected under the current `variant_status`
 * tag (`${variant}_started_v2`) for a study variant. The tag is versioned so
 * that sessions collected before this round-robin fix — which may be
 * unevenly distributed across sequences from the old hash-based assignment —
 * are excluded entirely rather than skewing new assignments; counting starts
 * clean at 0 from the moment this ships.
 *
 * `variant_status` is the single manual control for what counts:
 * - To include an old session, add `variant_status: "<variant>_started_v2"`
 *   to its document directly in the Firebase console.
 * - To exclude a session (e.g. bad/unusable data) so its sequence index gets
 *   reassigned to a future participant, remove or change that field on its
 *   document.
 * There's no admin UI for this yet; edit the field directly in the Firebase
 * console.
 *
 * Returns [] if Firestore isn't configured or the query fails, rather than
 * blocking the study — the caller falls back to sequence 0 in that case.
 */
export async function getUsedSequenceIndicesForVariant(variant: string): Promise<number[]> {
  if (!isFirestoreConfigured()) return [];
  try {
    const q = query(collection(db, 'sessions'), where('variant_status', '==', `${variant}_started_v2`));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => d.data().latin_square_sequence_index)
      .filter((i): i is number => typeof i === 'number');
  } catch (err) {
    console.error('Failed to get used sequence indices for variant', variant, err);
    return [];
  }
}

/**
 * Database helper that writes to Cloud Firestore, falling back to console log if credentials are unset.
 */
export async function logDatabase(collectionName: string, data: any) {
  if (!isFirestoreConfigured()) {
    console.warn(`[Firestore Unconfigured] Falling back to Console Log for Collection: ${collectionName}`);
    console.log(`[DB Write Log]`, data);
    return { error: null, fallback: true, data };
  }

  try {
    const payload = {
      ...cleanFirestorePayload(data),
      server_timestamp: serverTimestamp(),
    };

    if (collectionName === 'sessions' || collectionName === 'demographics' || collectionName === 'design_feedback_survey') {
      const docId = data.session_id;
      if (!docId) {
        throw new Error(`Missing session_id for ${collectionName} write.`);
      }
      await setDoc(doc(db, collectionName, docId), payload, { merge: true });
    } else {
      await addDoc(collection(db, collectionName), payload);
    }
    return { error: null, payload };
  } catch (err) {
    console.error(`Firestore write error on ${collectionName}:`, err);
    return { error: err };
  }
}
