/* global TextEncoder, TextDecoder, btoa, atob */
/**
 * Pure quiz engine: types, structural versioning, payload encoding,
 * deterministic/random shuffling, and answer grading across all
 * supported question types.
 */

export type QuestionType = 'single' | 'multiple' | 'boolean' | 'text' | 'order' | 'match';
export type FeedbackMode = 'immediate' | 'submit';
export type TimerMode = 'pauseable' | 'strict';
export type TimeoutAction = 'auto-submit' | 'lock' | 'warn-only';
export type ShowExplanationsMode = 'immediate' | 'after-submit' | 'after-pass';
export type MultipleScoringMode = 'all-or-nothing' | 'partial';
export type TextMatchMode = 'exact' | 'regex' | 'numeric';
export type PerPageOption = number | 'all';

export interface MatchPairMeta {
  id: string;
  rightId: string;
}

export interface TextConfigMeta {
  accepted: string[];
  match: TextMatchMode;
  caseSensitive: boolean;
  tolerance: number;
}

export interface QuestionMeta {
  id: string;
  type: QuestionType;
  points: number;
  multipleScoring?: MultipleScoringMode;
  correctIds?: string[];
  correctOrder?: string[];
  matchPairs?: MatchPairMeta[];
  textConfig?: TextConfigMeta;
}

export interface QuizConfig {
  storageKey: string;
  version: string;
  title: string;
  feedback: FeedbackMode;
  questionsPerPage: PerPageOption;
  perPageOptions: PerPageOption[];
  allowSkip: boolean;
  allowFlagging: boolean;
  lockChecked: boolean;
  timeLimit: number; // seconds, 0 = unlimited
  questionTimeLimit: number; // seconds, 0 = unlimited
  timerMode: TimerMode;
  onTimeout: TimeoutAction;
  maxRetries: number; // 0 = single attempt, Infinity = unlimited
  allowReset: boolean;
  allowFocusMode: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  defaultPoints: number;
  passingScore: number; // percentage 0..100, 0 = no pass/fail threshold
  liveScore: boolean;
  showExplanations: ShowExplanationsMode;
  multipleScoring: MultipleScoringMode;
}

export type QuestionAnswer =
  | string // single, boolean, text
  | string[] // multiple, order
  | Record<string, string>; // match: { leftPairId: chosenRightId }

export interface GradeResult {
  earned: number;
  max: number;
  isCorrect: boolean;
  isPartial: boolean;
}

export interface AttemptGradeSummary {
  earned: number;
  max: number;
  percentage: number;
  passed: boolean;
  correctCount: number;
  totalCount: number;
  missedIds: string[];
  perQuestion: Record<string, GradeResult>;
}

/** Encode arbitrary JSON-serializable data into UTF-8 safe base64. */
export function encodeQuizPayload(value: unknown): string {
  const json = JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/** Decode UTF-8 safe base64 JSON payload produced by `encodeQuizPayload`. */
export function decodeQuizPayload<T>(encoded: string): T | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/**
 * Compute a deterministic structural version hash from question IDs, types,
 * points, and option/answer keys—intentionally ignoring prose text so
 * translated variants sharing a `translationKey` share progress seamlessly.
 */
export function computeQuizVersion(questions: QuestionMeta[]): string {
  const structural = questions.map((q) => ({
    id: q.id,
    type: q.type,
    points: q.points,
    correctIds: [...(q.correctIds ?? [])].sort(),
    correctOrder: q.correctOrder ?? [],
    matchPairs: (q.matchPairs ?? []).map((p) => `${p.id}:${p.rightId}`).sort(),
  }));
  const str = JSON.stringify(structural);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Fisher-Yates shuffle returning a new array. */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Round points cleanly to 2 decimal places to avoid float drift. */
function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isQuestionAnswered(
  type: QuestionType,
  answer: QuestionAnswer | undefined,
  expectedPairCount = 0,
): boolean {
  if (answer === undefined || answer === null) return false;
  switch (type) {
    case 'single':
    case 'boolean':
      return typeof answer === 'string' && answer.length > 0;
    case 'text':
      return typeof answer === 'string' && answer.trim().length > 0;
    case 'multiple':
    case 'order':
      return Array.isArray(answer) && answer.length > 0;
    case 'match': {
      if (typeof answer !== 'object' || Array.isArray(answer)) return false;
      const values = Object.values(answer).filter((v) => typeof v === 'string' && v.length > 0);
      return expectedPairCount > 0 ? values.length >= expectedPairCount : values.length > 0;
    }
  }
}

/** Grade a single question against its metadata and user answer. */
export function gradeQuestion(meta: QuestionMeta, answer: QuestionAnswer | undefined): GradeResult {
  const max = Math.max(0, meta.points);
  if (answer === undefined || answer === null) {
    return { earned: 0, max, isCorrect: false, isPartial: false };
  }

  switch (meta.type) {
    case 'single':
    case 'boolean': {
      const selected = typeof answer === 'string' ? answer : '';
      const correct = meta.correctIds ?? [];
      const isCorrect = selected.length > 0 && correct.includes(selected);
      return { earned: isCorrect ? max : 0, max, isCorrect, isPartial: false };
    }

    case 'multiple': {
      const selected = Array.isArray(answer) ? Array.from(new Set(answer)) : [];
      const correctSet = new Set(meta.correctIds ?? []);
      if (correctSet.size === 0) {
        return { earned: 0, max, isCorrect: false, isPartial: false };
      }

      let rightPicks = 0;
      let wrongPicks = 0;
      for (const id of selected) {
        if (correctSet.has(id)) rightPicks++;
        else wrongPicks++;
      }

      const exactMatch = rightPicks === correctSet.size && wrongPicks === 0;
      if (exactMatch) {
        return { earned: max, max, isCorrect: true, isPartial: false };
      }

      if (meta.multipleScoring === 'partial' && rightPicks > 0) {
        const rawRatio = Math.max(0, (rightPicks - wrongPicks) / correctSet.size);
        const earned = roundPoints(max * rawRatio);
        return {
          earned,
          max,
          isCorrect: false,
          isPartial: earned > 0,
        };
      }

      return { earned: 0, max, isCorrect: false, isPartial: false };
    }

    case 'text': {
      const rawInput = typeof answer === 'string' ? answer.trim() : '';
      const cfg = meta.textConfig;
      if (!rawInput || !cfg || cfg.accepted.length === 0) {
        return { earned: 0, max, isCorrect: false, isPartial: false };
      }

      let isCorrect = false;
      if (cfg.match === 'numeric') {
        const userNum = Number(rawInput);
        if (!Number.isNaN(userNum)) {
          const tol = Math.max(0, cfg.tolerance ?? 0);
          isCorrect = cfg.accepted.some((acc) => {
            const target = Number(acc.trim());
            return !Number.isNaN(target) && Math.abs(userNum - target) <= tol;
          });
        }
      } else if (cfg.match === 'regex') {
        const flags = cfg.caseSensitive ? '' : 'i';
        isCorrect = cfg.accepted.some((pattern) => {
          try {
            return new RegExp(`^(?:${pattern})$`, flags).test(rawInput);
          } catch {
            return false;
          }
        });
      } else {
        const normInput = cfg.caseSensitive ? rawInput : rawInput.toLowerCase();
        isCorrect = cfg.accepted.some((acc) => {
          const normAcc = cfg.caseSensitive ? acc.trim() : acc.trim().toLowerCase();
          return normInput === normAcc;
        });
      }

      return { earned: isCorrect ? max : 0, max, isCorrect, isPartial: false };
    }

    case 'order': {
      const userOrder = Array.isArray(answer) ? answer : [];
      const expected = meta.correctOrder ?? [];
      if (expected.length === 0 || userOrder.length !== expected.length) {
        return { earned: 0, max, isCorrect: false, isPartial: false };
      }
      const isCorrect = expected.every((id, idx) => userOrder[idx] === id);
      return { earned: isCorrect ? max : 0, max, isCorrect, isPartial: false };
    }

    case 'match': {
      const pairs = meta.matchPairs ?? [];
      if (pairs.length === 0 || typeof answer !== 'object' || Array.isArray(answer)) {
        return { earned: 0, max, isCorrect: false, isPartial: false };
      }
      let matched = 0;
      for (const pair of pairs) {
        if (answer[pair.id] === pair.rightId) matched++;
      }
      const isCorrect = matched === pairs.length;
      if (isCorrect) {
        return { earned: max, max, isCorrect: true, isPartial: false };
      }
      if (matched > 0) {
        const earned = roundPoints(max * (matched / pairs.length));
        return { earned, max, isCorrect: false, isPartial: earned > 0 };
      }
      return { earned: 0, max, isCorrect: false, isPartial: false };
    }
  }
}

/** Grade a full attempt across a set of questions. */
export function gradeAttempt(
  questions: QuestionMeta[],
  answers: Record<string, QuestionAnswer>,
  passingScore = 0,
): AttemptGradeSummary {
  let earned = 0;
  let max = 0;
  let correctCount = 0;
  const missedIds: string[] = [];
  const perQuestion: Record<string, GradeResult> = {};

  for (const q of questions) {
    const res = gradeQuestion(q, answers[q.id]);
    perQuestion[q.id] = res;
    earned = roundPoints(earned + res.earned);
    max = roundPoints(max + res.max);
    if (res.isCorrect) {
      correctCount++;
    } else {
      missedIds.push(q.id);
    }
  }

  const percentage = max > 0 ? Math.round((earned / max) * 100) : 0;
  const passed = passingScore <= 0 ? true : percentage >= passingScore;

  return {
    earned,
    max,
    percentage,
    passed,
    correctCount,
    totalCount: questions.length,
    missedIds,
    perQuestion,
  };
}
