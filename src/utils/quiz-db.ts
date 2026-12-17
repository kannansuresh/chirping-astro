/* global indexedDB, IDBDatabase, IDBRequest */
/**
 * IndexedDB persistence for quiz attempts, timers, retake state, and score summaries.
 * Gracefully degrades to an in-memory map if IndexedDB is unavailable.
 */

import type { PerPageOption, QuestionAnswer } from './quiz-engine';

const DB_NAME = 'chirpy-quiz-db';
const DB_VERSION = 1;
const ATTEMPTS_STORE = 'attempts';
const SUMMARIES_STORE = 'summaries';

export type AttemptStatus = 'in_progress' | 'completed' | 'timed_out';
export type AttemptPracticeMode = 'full' | 'missed' | 'flagged';

export interface QuizAttemptRecord {
  attemptId: string;
  storageKey: string;
  quizVersion: string;
  practiceMode: AttemptPracticeMode;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: number;
  deadlineAt: number | null;
  paused: boolean;
  pausedAt: number | null;
  totalPausedMs: number;
  elapsedActiveMs: number;
  completedAt: number | null;
  questionOrder: string[];
  optionOrders: Record<string, string[]>;
  answers: Record<string, QuestionAnswer>;
  checkedIds: string[];
  flaggedIds: string[];
  currentPage: number;
  perPagePreference: PerPageOption;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  missedIds: string[];
}

export interface QuizSummaryRecord {
  storageKey: string;
  quizVersion: string;
  bestScore: number;
  bestPercentage: number;
  lastScore: number;
  lastPercentage: number;
  maxScore: number;
  attemptsUsed: number;
  passed: boolean;
  lastAttemptAt: number;
  lastMissedIds: string[];
  lastFlaggedIds: string[];
}

const memoryAttempts = new Map<string, QuizAttemptRecord>();
const memorySummaries = new Map<string, QuizSummaryRecord>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openQuizDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ATTEMPTS_STORE)) {
          const store = db.createObjectStore(ATTEMPTS_STORE, { keyPath: 'attemptId' });
          store.createIndex('storageKey', 'storageKey', { unique: false });
          store.createIndex('byQuizStatus', ['storageKey', 'status'], { unique: false });
        }
        if (!db.objectStoreNames.contains(SUMMARIES_STORE)) {
          db.createObjectStore(SUMMARIES_STORE, { keyPath: 'storageKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getQuizSummary(storageKey: string): Promise<QuizSummaryRecord | null> {
  const db = await openQuizDb();
  if (!db) return memorySummaries.get(storageKey) ?? null;

  try {
    const tx = db.transaction(SUMMARIES_STORE, 'readonly');
    const store = tx.objectStore(SUMMARIES_STORE);
    const result = await requestToPromise(store.get(storageKey));
    return (result as QuizSummaryRecord | undefined) ?? null;
  } catch {
    return memorySummaries.get(storageKey) ?? null;
  }
}

export async function getAttemptsForQuiz(storageKey: string): Promise<QuizAttemptRecord[]> {
  const db = await openQuizDb();
  if (!db) {
    return Array.from(memoryAttempts.values())
      .filter((a) => a.storageKey === storageKey)
      .sort((a, b) => b.startedAt - a.startedAt);
  }

  try {
    const tx = db.transaction(ATTEMPTS_STORE, 'readonly');
    const index = tx.objectStore(ATTEMPTS_STORE).index('storageKey');
    const rows = (await requestToPromise(index.getAll(storageKey))) as QuizAttemptRecord[];
    return rows.sort((a, b) => b.startedAt - a.startedAt);
  } catch {
    return [];
  }
}

export async function getInProgressAttempt(storageKey: string): Promise<QuizAttemptRecord | null> {
  const attempts = await getAttemptsForQuiz(storageKey);
  return attempts.find((a) => a.status === 'in_progress') ?? null;
}

export async function saveAttempt(attempt: QuizAttemptRecord): Promise<void> {
  memoryAttempts.set(attempt.attemptId, attempt);
  const db = await openQuizDb();
  if (!db) return;

  try {
    const tx = db.transaction(ATTEMPTS_STORE, 'readwrite');
    tx.objectStore(ATTEMPTS_STORE).put(attempt);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Fallback already updated in memory
  }
}

export async function completeAttemptAndUpdateSummary(
  attempt: QuizAttemptRecord,
): Promise<QuizSummaryRecord> {
  await saveAttempt(attempt);

  const existing = await getQuizSummary(attempt.storageKey);
  const isFullAttempt = attempt.practiceMode === 'full';
  const prevAttempts = existing?.attemptsUsed ?? 0;

  const summary: QuizSummaryRecord = {
    storageKey: attempt.storageKey,
    quizVersion: attempt.quizVersion,
    bestScore: isFullAttempt
      ? Math.max(existing?.bestScore ?? 0, attempt.score)
      : (existing?.bestScore ?? attempt.score),
    bestPercentage: isFullAttempt
      ? Math.max(existing?.bestPercentage ?? 0, attempt.percentage)
      : (existing?.bestPercentage ?? attempt.percentage),
    lastScore: attempt.score,
    lastPercentage: attempt.percentage,
    maxScore: isFullAttempt ? attempt.maxScore : (existing?.maxScore ?? attempt.maxScore),
    attemptsUsed: isFullAttempt ? prevAttempts + 1 : Math.max(prevAttempts, 1),
    passed: (existing?.passed ?? false) || attempt.passed,
    lastAttemptAt: attempt.completedAt ?? Date.now(),
    lastMissedIds: attempt.missedIds,
    lastFlaggedIds: attempt.flaggedIds,
  };

  memorySummaries.set(attempt.storageKey, summary);
  const db = await openQuizDb();
  if (db) {
    try {
      const tx = db.transaction(SUMMARIES_STORE, 'readwrite');
      tx.objectStore(SUMMARIES_STORE).put(summary);
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Fallback already updated in memory
    }
  }

  return summary;
}

export async function resetQuizProgress(storageKey: string): Promise<void> {
  for (const [id, rec] of memoryAttempts.entries()) {
    if (rec.storageKey === storageKey) memoryAttempts.delete(id);
  }
  memorySummaries.delete(storageKey);

  const db = await openQuizDb();
  if (!db) return;

  try {
    const existing = await getAttemptsForQuiz(storageKey);
    const tx = db.transaction([ATTEMPTS_STORE, SUMMARIES_STORE], 'readwrite');
    const attemptsStore = tx.objectStore(ATTEMPTS_STORE);
    for (const row of existing) {
      attemptsStore.delete(row.attemptId);
    }
    tx.objectStore(SUMMARIES_STORE).delete(storageKey);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore DB errors
  }
}

export function createAttemptId(storageKey: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${storageKey}::${Date.now()}::${rand}`;
}
