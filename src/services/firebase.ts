import { initializeApp, getApps, deleteApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  Auth,
  User,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  writeBatch,
  Firestore,
} from 'firebase/firestore';
import { CloudExamBundle, FirebaseConfig, UserStats, VocabWord } from '../types';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function parseFirebaseConfig(rawJson: string): FirebaseConfig | null {
  if (!rawJson.trim()) return null;
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed.apiKey && parsed.projectId && parsed.appId) {
      return parsed as FirebaseConfig;
    }
    return null;
  } catch {
    return null;
  }
}

export function getEnvFirebaseConfig(): FirebaseConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  if (apiKey && authDomain && projectId && appId) {
    return {
      apiKey,
      authDomain,
      projectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId,
    };
  }
  return null;
}

export async function initFirebase(config: FirebaseConfig): Promise<{ auth: Auth; db: Firestore }> {
  const existing = getApps();
  if (existing.length > 0 && appInstance) {
    if (authInstance && dbInstance) {
      return { auth: authInstance, db: dbInstance };
    }
  }
  if (existing.length > 0) {
    await Promise.all(existing.map((a) => deleteApp(a)));
  }

  appInstance = initializeApp(config);
  authInstance = getAuth(appInstance);
  try {
    dbInstance = initializeFirestore(appInstance, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    dbInstance = getFirestore(appInstance);
  }
  return { auth: authInstance, db: dbInstance };
}

export function getFirebaseAuth(): Auth | null {
  return authInstance;
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, callback);
}

export async function loginWithGoogle(): Promise<User> {
  if (!authInstance) throw new Error('Firebase chưa được cấu hình.');
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(authInstance, provider);
  return result.user;
}

export async function logoutFirebase(): Promise<void> {
  if (!authInstance) return;
  await signOut(authInstance);
}

export async function fetchCloudVocab(uid: string): Promise<VocabWord[]> {
  if (!dbInstance) return [];
  const snap = await getDocs(collection(dbInstance, 'users', uid, 'vocab'));
  return snap.docs.map((d) => d.data() as VocabWord);
}

export async function saveCloudWord(uid: string, word: VocabWord): Promise<void> {
  if (!dbInstance) return;
  const ref = doc(dbInstance, 'users', uid, 'vocab', word.id);
  await setDoc(ref, word, { merge: true });
}

export async function deleteCloudWord(uid: string, wordId: string): Promise<void> {
  if (!dbInstance) return;
  const ref = doc(dbInstance, 'users', uid, 'vocab', wordId);
  await deleteDoc(ref);
}

export async function deleteCloudWordsBatch(uid: string, wordIds: string[]): Promise<void> {
  if (!dbInstance || wordIds.length === 0) return;
  const chunkSize = 400;
  for (let i = 0; i < wordIds.length; i += chunkSize) {
    const batch = writeBatch(dbInstance);
    const slice = wordIds.slice(i, i + chunkSize);
    for (const wordId of slice) {
      const ref = doc(dbInstance, 'users', uid, 'vocab', wordId);
      batch.delete(ref);
    }
    await batch.commit();
  }
}

export async function saveCloudWordsBatch(uid: string, words: VocabWord[]): Promise<void> {
  if (!dbInstance || words.length === 0) return;
  const chunkSize = 400;
  for (let i = 0; i < words.length; i += chunkSize) {
    const batch = writeBatch(dbInstance);
    const slice = words.slice(i, i + chunkSize);
    for (const word of slice) {
      const ref = doc(dbInstance, 'users', uid, 'vocab', word.id);
      batch.set(ref, word, { merge: true });
    }
    await batch.commit();
  }
}

export async function fetchCloudStats(uid: string): Promise<UserStats | null> {
  if (!dbInstance) return null;
  const ref = doc(dbInstance, 'users', uid, 'meta', 'stats');
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as UserStats) : null;
}

export async function saveCloudStats(uid: string, stats: UserStats): Promise<void> {
  if (!dbInstance) return;
  const ref = doc(dbInstance, 'users', uid, 'meta', 'stats');
  await setDoc(ref, stats, { merge: true });
}

function stripUndefinedDeep<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export async function fetchCloudExamBundle(uid: string): Promise<CloudExamBundle | null> {
  if (!dbInstance) return null;
  const ref = doc(dbInstance, 'users', uid, 'meta', 'examData');
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as CloudExamBundle) : null;
}

export async function saveCloudExamBundle(uid: string, bundle: CloudExamBundle): Promise<void> {
  if (!dbInstance) return;
  const ref = doc(dbInstance, 'users', uid, 'meta', 'examData');
  // Keep payload safe within Firestore 1MB doc limit by trimming oldest full attempts if huge
  const trimmed: CloudExamBundle = {
    attempts: bundle.attempts.slice(0, 30),
    customExams: bundle.customExams.slice(0, 15),
    wrongQuestions: bundle.wrongQuestions.slice(0, 150),
    updatedAt: bundle.updatedAt,
  };
  await setDoc(ref, stripUndefinedDeep(trimmed), { merge: true });
}
