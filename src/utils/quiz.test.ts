import { describe, expect, test } from 'bun:test';
import {
  computeQuizVersion,
  decodeQuizPayload,
  encodeQuizPayload,
  gradeAttempt,
  gradeQuestion,
  type QuestionMeta,
} from './quiz-engine';
import {
  createDefaultQuizModel,
  detectRichFeatures,
  parseQuizFromMdx,
  serializeQuizPostToMdx,
  serializeQuizToMdx,
} from './quiz-mdx';

describe('quiz-engine', () => {
  test('encodes and decodes UTF-8 payloads cleanly', () => {
    const payload = { ok: true, label: 'Café Δx → ∞', ids: ['a', 'b'] };
    const encoded = encodeQuizPayload(payload);
    expect(decodeQuizPayload<typeof payload>(encoded)).toEqual(payload);
  });

  test('grades single and boolean questions', () => {
    const q: QuestionMeta = { id: 'q1', type: 'single', points: 10, correctIds: ['b'] };
    expect(gradeQuestion(q, 'b')).toEqual({
      earned: 10,
      max: 10,
      isCorrect: true,
      isPartial: false,
    });
    expect(gradeQuestion(q, 'a')).toEqual({
      earned: 0,
      max: 10,
      isCorrect: false,
      isPartial: false,
    });
  });

  test('grades multiple-choice with all-or-nothing and partial scoring', () => {
    const qAll: QuestionMeta = {
      id: 'q2',
      type: 'multiple',
      points: 10,
      correctIds: ['a', 'c'],
      multipleScoring: 'all-or-nothing',
    };
    expect(gradeQuestion(qAll, ['a'])).toEqual({
      earned: 0,
      max: 10,
      isCorrect: false,
      isPartial: false,
    });
    expect(gradeQuestion(qAll, ['c', 'a'])).toEqual({
      earned: 10,
      max: 10,
      isCorrect: true,
      isPartial: false,
    });

    const qPartial: QuestionMeta = {
      ...qAll,
      multipleScoring: 'partial',
    };
    expect(gradeQuestion(qPartial, ['a'])).toEqual({
      earned: 5,
      max: 10,
      isCorrect: false,
      isPartial: true,
    });
    expect(gradeQuestion(qPartial, ['a', 'b'])).toEqual({
      earned: 0,
      max: 10,
      isCorrect: false,
      isPartial: false,
    });
  });

  test('grades text questions across exact, regex, and numeric modes', () => {
    const exactQ: QuestionMeta = {
      id: 'q3',
      type: 'text',
      points: 5,
      textConfig: { accepted: ['ngOnInit'], match: 'exact', caseSensitive: false, tolerance: 0 },
    };
    expect(gradeQuestion(exactQ, '  ngoninit ').isCorrect).toBe(true);

    const numQ: QuestionMeta = {
      id: 'q4',
      type: 'text',
      points: 5,
      textConfig: { accepted: ['3.14'], match: 'numeric', caseSensitive: false, tolerance: 0.02 },
    };
    expect(gradeQuestion(numQ, '3.15').isCorrect).toBe(true);
    expect(gradeQuestion(numQ, '3.2').isCorrect).toBe(false);

    const regexQ: QuestionMeta = {
      id: 'q5',
      type: 'text',
      points: 5,
      textConfig: {
        accepted: ['signal\\(\\d+\\)'],
        match: 'regex',
        caseSensitive: true,
        tolerance: 0,
      },
    };
    expect(gradeQuestion(regexQ, 'signal(42)').isCorrect).toBe(true);
    expect(gradeQuestion(regexQ, 'Signal(42)').isCorrect).toBe(false);
  });

  test('grades order and match questions', () => {
    const orderQ: QuestionMeta = {
      id: 'q6',
      type: 'order',
      points: 10,
      correctOrder: ['step-1', 'step-2', 'step-3'],
    };
    expect(gradeQuestion(orderQ, ['step-1', 'step-2', 'step-3']).isCorrect).toBe(true);
    expect(gradeQuestion(orderQ, ['step-2', 'step-1', 'step-3']).isCorrect).toBe(false);

    const matchQ: QuestionMeta = {
      id: 'q7',
      type: 'match',
      points: 10,
      matchPairs: [
        { id: 'p1', rightId: 'p1' },
        { id: 'p2', rightId: 'p2' },
      ],
    };
    expect(gradeQuestion(matchQ, { p1: 'p1', p2: 'p2' }).isCorrect).toBe(true);
    expect(gradeQuestion(matchQ, { p1: 'p1', p2: 'p1' })).toEqual({
      earned: 5,
      max: 10,
      isCorrect: false,
      isPartial: true,
    });
  });

  test('computes structural version and attempt summary', () => {
    const qs: QuestionMeta[] = [
      { id: 'q1', type: 'single', points: 10, correctIds: ['a'] },
      { id: 'q2', type: 'boolean', points: 10, correctIds: ['t'] },
    ];
    expect(computeQuizVersion(qs)).toBe(computeQuizVersion([...qs]));

    const summary = gradeAttempt(qs, { q1: 'a', q2: 'f' }, 60);
    expect(summary.earned).toBe(10);
    expect(summary.max).toBe(20);
    expect(summary.percentage).toBe(50);
    expect(summary.passed).toBe(false);
    expect(summary.missedIds).toEqual(['q2']);
  });
});

describe('quiz-mdx round-trip', () => {
  test('serializes and parses quiz model preserving rich content and settings', () => {
    const model = createDefaultQuizModel();
    model.id = 'signals-check';
    model.title = 'Signals Quiz';
    model.timeLimit = 300;
    model.allowFocusMode = false;
    model.shuffleQuestions = true;
    model.questions.push({
      id: 'q2',
      type: 'match',
      points: 15,
      prompt: 'Match each diagram with its meaning: $O(1)$',
      options: [],
      matchPairs: [
        { id: 'p1', left: '```mermaid\nflowchart LR\nA-->B\n```', right: 'Flow' },
        { id: 'p2', left: '`signal()`', right: 'Writable state' },
      ],
      accepted: [],
      textMatch: 'exact',
      caseSensitive: false,
      tolerance: 0,
      placeholder: '',
      explanation: 'Signals track dependencies automatically.',
    });

    const features = detectRichFeatures(model);
    expect(features).toEqual({ mermaid: true, math: true });

    const mdx = serializeQuizToMdx(model);
    const parsed = parseQuizFromMdx(mdx);
    expect(parsed).not.toBeNull();
    expect(parsed?.id).toBe('signals-check');
    expect(parsed?.timeLimit).toBe(300);
    expect(parsed?.allowFocusMode).toBe(false);
    expect(parsed?.shuffleQuestions).toBe(true);
    expect(parsed?.questions.length).toBe(2);
    expect(parsed?.questions[1].type).toBe('match');
    expect(parsed?.questions[1].matchPairs[0].left).toContain('```mermaid');

    const fullPost = serializeQuizPostToMdx(model, {
      title: 'Signals Quiz Post',
      description: 'Practice quiz',
      pubDate: '2026-12-17',
      tags: ['angular'],
      categories: ['Quizzes'],
      translationKey: 'signals-quiz',
    });
    expect(fullPost).toContain('mermaid: true');
    expect(fullPost).toContain('math: true');
    expect(fullPost).toContain('translationKey: signals-quiz');
  });
});
