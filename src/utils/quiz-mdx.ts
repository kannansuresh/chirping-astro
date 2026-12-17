/**
 * Canonical MDX serializer and round-trip parser for the Quiz Designer.
 * Produces clean `.mdx` compatible with `<Quiz>`, `<Question>`, `<Option>`,
 * `<MatchPair>`, and `<Explanation>`.
 */

import type {
  FeedbackMode,
  MultipleScoringMode,
  PerPageOption,
  QuestionType,
  ShowExplanationsMode,
  TextMatchMode,
  TimeoutAction,
  TimerMode,
} from './quiz-engine';

export interface DesignerOption {
  id: string;
  body: string;
  correct: boolean;
  order: number;
}

export interface DesignerMatchPair {
  id: string;
  left: string;
  right: string;
}

export interface DesignerQuestion {
  id: string;
  type: QuestionType;
  points?: number;
  multipleScoring?: MultipleScoringMode;
  prompt: string;
  options: DesignerOption[];
  matchPairs: DesignerMatchPair[];
  accepted: string[];
  textMatch: TextMatchMode;
  caseSensitive: boolean;
  tolerance: number;
  placeholder: string;
  explanation: string;
}

export interface DesignerQuizModel {
  id: string;
  title: string;
  translationKey: string;
  feedback: FeedbackMode;
  questionsPerPage: PerPageOption;
  perPageOptions: PerPageOption[];
  allowSkip: boolean;
  allowFlagging: boolean;
  lockChecked: boolean;
  timeLimit: number;
  questionTimeLimit: number;
  timerMode: TimerMode;
  onTimeout: TimeoutAction;
  maxRetries: number | null; // null = unlimited
  allowReset: boolean;
  allowFocusMode: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  defaultPoints: number;
  passingScore: number;
  liveScore: boolean;
  showExplanations: ShowExplanationsMode;
  multipleScoring: MultipleScoringMode;
  questions: DesignerQuestion[];
}

export interface PostExportMeta {
  title: string;
  description: string;
  pubDate: string;
  tags: string[];
  categories: string[];
  translationKey: string;
  importDepth?: number;
}

export function createDefaultQuizModel(): DesignerQuizModel {
  return {
    id: '',
    title: 'Knowledge Check',
    translationKey: '',
    feedback: 'immediate',
    questionsPerPage: 5,
    perPageOptions: [1, 5, 10, 'all'],
    allowSkip: true,
    allowFlagging: true,
    lockChecked: true,
    timeLimit: 0,
    questionTimeLimit: 0,
    timerMode: 'pauseable',
    onTimeout: 'auto-submit',
    maxRetries: null,
    allowReset: true,
    allowFocusMode: true,
    shuffleQuestions: false,
    shuffleOptions: true,
    defaultPoints: 10,
    passingScore: 70,
    liveScore: true,
    showExplanations: 'immediate',
    multipleScoring: 'partial',
    questions: [
      {
        id: 'q1',
        type: 'single',
        prompt: 'Which Astro directory stores blog posts by locale?',
        options: [
          { id: 'a', body: '`src/content/posts/<locale>/`', correct: true, order: 1 },
          { id: 'b', body: '`public/posts/<locale>/`', correct: false, order: 2 },
          { id: 'c', body: '`src/pages/blog/`', correct: false, order: 3 },
        ],
        matchPairs: [],
        accepted: [],
        textMatch: 'exact',
        caseSensitive: false,
        tolerance: 0,
        placeholder: '',
        explanation:
          'Content collections read posts from `src/content/posts/<locale>/` and validate frontmatter with Zod.',
      },
    ],
  };
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function indentBlock(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .trim()
    .split('\n')
    .map((line) => (line.length > 0 ? `${pad}${line}` : ''))
    .join('\n');
}

/** Detect whether any prompt, option, match pair, or explanation uses Mermaid or KaTeX math. */
export function detectRichFeatures(model: DesignerQuizModel): { mermaid: boolean; math: boolean } {
  const chunks: string[] = [];
  for (const q of model.questions) {
    chunks.push(q.prompt, q.explanation);
    for (const o of q.options) chunks.push(o.body);
    for (const p of q.matchPairs) chunks.push(p.left, p.right);
  }
  const combined = chunks.join('\n');
  const mermaid = /```mermaid\b/.test(combined);
  const math = /\$\$[\s\S]+?\$\$|\$[^\s$][^$\n]*?\$/.test(combined);
  return { mermaid, math };
}

/** Serialize a `DesignerQuizModel` into clean `<Quiz>...</Quiz>` MDX markup. */
export function serializeQuizToMdx(model: DesignerQuizModel): string {
  const props: string[] = [];
  if (model.id.trim()) props.push(`id="${escapeAttr(model.id.trim())}"`);
  if (model.title.trim()) props.push(`title="${escapeAttr(model.title.trim())}"`);
  if (model.translationKey.trim()) {
    props.push(`translationKey="${escapeAttr(model.translationKey.trim())}"`);
  }
  if (model.feedback !== 'immediate') props.push(`feedback="${model.feedback}"`);
  if (model.questionsPerPage !== 5) {
    props.push(
      model.questionsPerPage === 'all'
        ? `questionsPerPage="all"`
        : `questionsPerPage={${model.questionsPerPage}}`,
    );
  }
  const perPageArr = model.perPageOptions
    .map((v) => (v === 'all' ? `'all'` : String(v)))
    .join(', ');
  if (perPageArr !== "1, 5, 10, 'all'") {
    props.push(`perPageOptions={[${perPageArr}]}`);
  }
  if (!model.allowSkip) props.push('allowSkip={false}');
  if (!model.allowFlagging) props.push('allowFlagging={false}');
  if (!model.lockChecked) props.push('lockChecked={false}');
  if (model.timeLimit > 0) props.push(`timeLimit={${model.timeLimit}}`);
  if (model.questionTimeLimit > 0) props.push(`questionTimeLimit={${model.questionTimeLimit}}`);
  if (model.timerMode !== 'pauseable') props.push(`timerMode="${model.timerMode}"`);
  if (model.onTimeout !== 'auto-submit') props.push(`onTimeout="${model.onTimeout}"`);
  if (model.maxRetries !== null) props.push(`maxRetries={${model.maxRetries}}`);
  if (!model.allowReset) props.push('allowReset={false}');
  if (!model.allowFocusMode) props.push('allowFocusMode={false}');
  if (model.shuffleQuestions) props.push('shuffleQuestions');
  if (model.shuffleOptions) props.push('shuffleOptions');
  if (model.defaultPoints !== 10) props.push(`defaultPoints={${model.defaultPoints}}`);
  if (model.passingScore > 0) props.push(`passingScore={${model.passingScore}}`);
  if (!model.liveScore) props.push('liveScore={false}');
  if (model.showExplanations !== 'immediate') {
    props.push(`showExplanations="${model.showExplanations}"`);
  }
  if (model.multipleScoring !== 'all-or-nothing') {
    props.push(`multipleScoring="${model.multipleScoring}"`);
  }

  const openQuiz = props.length > 0 ? `<Quiz\n  ${props.join('\n  ')}\n>` : '<Quiz>';

  const qBlocks = model.questions.map((q) => {
    const qProps: string[] = [`id="${escapeAttr(q.id)}"`, `type="${q.type}"`];
    if (q.points !== undefined && q.points !== model.defaultPoints) {
      qProps.push(`points={${q.points}}`);
    }
    if (q.type === 'multiple' && q.multipleScoring && q.multipleScoring !== model.multipleScoring) {
      qProps.push(`multipleScoring="${q.multipleScoring}"`);
    }
    if (q.type === 'text') {
      const acc = q.accepted.map((a) => JSON.stringify(a)).join(', ');
      qProps.push(`accepted={[${acc}]}`);
      if (q.textMatch !== 'exact') qProps.push(`textMatch="${q.textMatch}"`);
      if (q.caseSensitive) qProps.push('caseSensitive');
      if (q.textMatch === 'numeric' && q.tolerance > 0) qProps.push(`tolerance={${q.tolerance}}`);
      if (q.placeholder.trim()) qProps.push(`placeholder="${escapeAttr(q.placeholder.trim())}"`);
    }

    const innerParts: string[] = [];
    if (q.prompt.trim()) {
      innerParts.push(indentBlock(q.prompt, 4));
    }

    if (q.type === 'single' || q.type === 'multiple' || q.type === 'boolean') {
      for (const opt of q.options) {
        const oProps = [`id="${escapeAttr(opt.id)}"`];
        if (opt.correct) oProps.push('correct');
        innerParts.push(
          `    <Option ${oProps.join(' ')}>\n${indentBlock(opt.body, 6)}\n    </Option>`,
        );
      }
    } else if (q.type === 'order') {
      q.options.forEach((opt, idx) => {
        const ord = opt.order > 0 ? opt.order : idx + 1;
        innerParts.push(
          `    <Option id="${escapeAttr(opt.id)}" order={${ord}}>\n${indentBlock(opt.body, 6)}\n    </Option>`,
        );
      });
    } else if (q.type === 'match') {
      for (const pair of q.matchPairs) {
        innerParts.push(
          [
            `    <MatchPair id="${escapeAttr(pair.id)}">`,
            `      <Fragment slot="left">\n${indentBlock(pair.left, 8)}\n      </Fragment>`,
            `      <Fragment slot="right">\n${indentBlock(pair.right, 8)}\n      </Fragment>`,
            '    </MatchPair>',
          ].join('\n'),
        );
      }
    }

    if (q.explanation.trim()) {
      innerParts.push(`    <Explanation>\n${indentBlock(q.explanation, 6)}\n    </Explanation>`);
    }

    return `  <Question ${qProps.join(' ')}>\n${innerParts.join('\n\n')}\n  </Question>`;
  });

  return `${openQuiz}\n${qBlocks.join('\n\n')}\n</Quiz>`;
}

/** Serialize a full `.mdx` blog post containing frontmatter, imports, and `<Quiz>`. */
export function serializeQuizPostToMdx(model: DesignerQuizModel, meta: PostExportMeta): string {
  const features = detectRichFeatures(model);
  const depthPrefix = '../'.repeat(meta.importDepth ?? 3);
  const tagsList = meta.tags.map((t) => JSON.stringify(t)).join(', ');
  const catList = meta.categories.map((c) => JSON.stringify(c)).join(', ');

  const fmLines = [
    '---',
    `title: ${JSON.stringify(meta.title || model.title || 'Quiz Post')}`,
    `description: ${JSON.stringify(meta.description || 'Interactive quiz post.')}`,
    `pubDate: ${meta.pubDate || new Date().toISOString().slice(0, 10)}`,
    `tags: [${tagsList || '"quiz"'}]`,
    `categories: [${catList || '"Quizzes"'}]`,
  ];
  if (meta.translationKey.trim()) {
    fmLines.push(`translationKey: ${meta.translationKey.trim()}`);
  }
  if (features.mermaid) fmLines.push('mermaid: true');
  if (features.math) fmLines.push('math: true');
  fmLines.push('---', '');

  const imports = [
    `import { Quiz, Question, Option, MatchPair, Explanation } from '${depthPrefix}components/quiz';`,
    '',
  ];

  return `${fmLines.join('\n')}\n${imports.join('\n')}\n${serializeQuizToMdx(model)}\n`;
}

// ---------------------------------------------------------------------------
// Round-trip MDX parser for canonical `<Quiz>...</Quiz>` markup
// ---------------------------------------------------------------------------

function parseAttributes(attrStr: string): Record<string, string | number | boolean | unknown[]> {
  const attrs: Record<string, string | number | boolean | unknown[]> = {};
  const regex = /([a-zA-Z_][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([\s\S]*?)\}))?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrStr)) !== null) {
    const key = match[1];
    if (match[2] !== undefined) {
      attrs[key] = match[2];
    } else if (match[3] !== undefined) {
      attrs[key] = match[3];
    } else if (match[4] !== undefined) {
      const rawExpr = match[4].trim();
      if (rawExpr === 'true') attrs[key] = true;
      else if (rawExpr === 'false') attrs[key] = false;
      else if (/^-?\d+(\.\d+)?$/.test(rawExpr)) attrs[key] = Number(rawExpr);
      else if (rawExpr.startsWith('[') && rawExpr.endsWith(']')) {
        try {
          attrs[key] = JSON.parse(rawExpr.replace(/'/g, '"')) as unknown[];
        } catch {
          attrs[key] = [];
        }
      } else {
        attrs[key] = rawExpr;
      }
    } else {
      attrs[key] = true;
    }
  }
  return attrs;
}

function dedentBlock(text: string): string {
  const lines = text.replace(/^\n+|\n+$/g, '').split('\n');
  const indents = lines
    .filter((l) => l.trim().length > 0)
    .map((l) => l.match(/^(\s*)/)?.[1].length ?? 0);
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
  return lines
    .map((l) => l.slice(minIndent))
    .join('\n')
    .trim();
}

function extractTagBlocks(
  source: string,
  tagName: string,
): Array<{
  attrs: Record<string, string | number | boolean | unknown[]>;
  inner: string;
  fullMatch: string;
}> {
  const blocks: Array<{
    attrs: Record<string, string | number | boolean | unknown[]>;
    inner: string;
    fullMatch: string;
  }> = [];
  const regex = new RegExp(`<${tagName}(\\b[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'g');
  let m: RegExpExecArray | null;
  while ((m = regex.exec(source)) !== null) {
    blocks.push({
      attrs: parseAttributes(m[1] ?? ''),
      inner: m[2] ?? '',
      fullMatch: m[0],
    });
  }
  return blocks;
}

/**
 * Parse a `<Quiz>...</Quiz>` MDX snippet (or full `.mdx` file containing one)
 * back into a `DesignerQuizModel` for editing in the Quiz Designer.
 */
export function parseQuizFromMdx(mdxSource: string): DesignerQuizModel | null {
  const quizMatch = mdxSource.match(/<Quiz(\b[\s\S]*?)?>([\s\S]*?)<\/Quiz>/);
  if (!quizMatch) return null;

  const model = createDefaultQuizModel();
  const qAttrs = parseAttributes(quizMatch[1] ?? '');
  const quizInner = quizMatch[2] ?? '';

  if (typeof qAttrs.id === 'string') model.id = qAttrs.id;
  if (typeof qAttrs.title === 'string') model.title = qAttrs.title;
  if (typeof qAttrs.translationKey === 'string') model.translationKey = qAttrs.translationKey;
  if (qAttrs.feedback === 'immediate' || qAttrs.feedback === 'submit') {
    model.feedback = qAttrs.feedback;
  }
  if (qAttrs.questionsPerPage === 'all' || typeof qAttrs.questionsPerPage === 'number') {
    model.questionsPerPage = qAttrs.questionsPerPage;
  }
  if (Array.isArray(qAttrs.perPageOptions)) {
    const parsed = qAttrs.perPageOptions.filter(
      (v): v is PerPageOption => v === 'all' || (typeof v === 'number' && v > 0),
    );
    if (parsed.length > 0) model.perPageOptions = parsed;
  }
  if (typeof qAttrs.allowSkip === 'boolean') model.allowSkip = qAttrs.allowSkip;
  if (typeof qAttrs.allowFlagging === 'boolean') model.allowFlagging = qAttrs.allowFlagging;
  if (typeof qAttrs.lockChecked === 'boolean') model.lockChecked = qAttrs.lockChecked;
  if (typeof qAttrs.timeLimit === 'number') model.timeLimit = qAttrs.timeLimit;
  if (typeof qAttrs.questionTimeLimit === 'number') {
    model.questionTimeLimit = qAttrs.questionTimeLimit;
  }
  if (qAttrs.timerMode === 'pauseable' || qAttrs.timerMode === 'strict') {
    model.timerMode = qAttrs.timerMode;
  }
  if (
    qAttrs.onTimeout === 'auto-submit' ||
    qAttrs.onTimeout === 'lock' ||
    qAttrs.onTimeout === 'warn-only'
  ) {
    model.onTimeout = qAttrs.onTimeout;
  }
  if (typeof qAttrs.maxRetries === 'number') model.maxRetries = qAttrs.maxRetries;
  if (typeof qAttrs.allowReset === 'boolean') model.allowReset = qAttrs.allowReset;
  if (typeof qAttrs.allowFocusMode === 'boolean') {
    model.allowFocusMode = qAttrs.allowFocusMode;
  } else if (typeof qAttrs.allowFullscreen === 'boolean') {
    model.allowFocusMode = qAttrs.allowFullscreen;
  }
  if (typeof qAttrs.shuffleQuestions === 'boolean')
    model.shuffleQuestions = qAttrs.shuffleQuestions;
  if (typeof qAttrs.shuffleOptions === 'boolean') model.shuffleOptions = qAttrs.shuffleOptions;
  if (typeof qAttrs.defaultPoints === 'number') model.defaultPoints = qAttrs.defaultPoints;
  if (typeof qAttrs.passingScore === 'number') model.passingScore = qAttrs.passingScore;
  if (typeof qAttrs.liveScore === 'boolean') model.liveScore = qAttrs.liveScore;
  if (
    qAttrs.showExplanations === 'immediate' ||
    qAttrs.showExplanations === 'after-submit' ||
    qAttrs.showExplanations === 'after-pass'
  ) {
    model.showExplanations = qAttrs.showExplanations;
  }
  if (qAttrs.multipleScoring === 'all-or-nothing' || qAttrs.multipleScoring === 'partial') {
    model.multipleScoring = qAttrs.multipleScoring;
  }

  const questionBlocks = extractTagBlocks(quizInner, 'Question');
  if (questionBlocks.length === 0) return model;

  model.questions = questionBlocks.map((qb, qIdx) => {
    const type = (typeof qb.attrs.type === 'string' ? qb.attrs.type : 'single') as QuestionType;
    const id = typeof qb.attrs.id === 'string' ? qb.attrs.id : `q${qIdx + 1}`;
    const points = typeof qb.attrs.points === 'number' ? qb.attrs.points : undefined;
    const multipleScoring =
      qb.attrs.multipleScoring === 'all-or-nothing' || qb.attrs.multipleScoring === 'partial'
        ? qb.attrs.multipleScoring
        : undefined;

    const optionBlocks = extractTagBlocks(qb.inner, 'Option');
    const matchBlocks = extractTagBlocks(qb.inner, 'MatchPair');
    const explanationBlocks = extractTagBlocks(qb.inner, 'Explanation');

    let promptRaw = qb.inner;
    for (const ob of optionBlocks) promptRaw = promptRaw.replace(ob.fullMatch, '');
    for (const mb of matchBlocks) promptRaw = promptRaw.replace(mb.fullMatch, '');
    for (const eb of explanationBlocks) promptRaw = promptRaw.replace(eb.fullMatch, '');

    const options: DesignerOption[] = optionBlocks.map((ob, oIdx) => ({
      id: typeof ob.attrs.id === 'string' ? ob.attrs.id : String.fromCharCode(97 + oIdx),
      body: dedentBlock(ob.inner),
      correct: Boolean(ob.attrs.correct),
      order: typeof ob.attrs.order === 'number' ? ob.attrs.order : oIdx + 1,
    }));

    const matchPairs: DesignerMatchPair[] = matchBlocks.map((mb, mIdx) => {
      const leftMatch = mb.inner.match(/<Fragment\s+slot=["']left["']>([\s\S]*?)<\/Fragment>/);
      const rightMatch = mb.inner.match(/<Fragment\s+slot=["']right["']>([\s\S]*?)<\/Fragment>/);
      return {
        id: typeof mb.attrs.id === 'string' ? mb.attrs.id : `p${mIdx + 1}`,
        left: leftMatch
          ? dedentBlock(leftMatch[1])
          : typeof mb.attrs.left === 'string'
            ? mb.attrs.left
            : '',
        right: rightMatch
          ? dedentBlock(rightMatch[1])
          : typeof mb.attrs.right === 'string'
            ? mb.attrs.right
            : '',
      };
    });

    const accepted = Array.isArray(qb.attrs.accepted)
      ? qb.attrs.accepted.map((v) => String(v))
      : typeof qb.attrs.accepted === 'string'
        ? [qb.attrs.accepted]
        : [];

    const textMatch =
      qb.attrs.textMatch === 'regex' || qb.attrs.textMatch === 'numeric'
        ? qb.attrs.textMatch
        : 'exact';

    return {
      id,
      type,
      points,
      multipleScoring,
      prompt: dedentBlock(promptRaw),
      options,
      matchPairs,
      accepted,
      textMatch,
      caseSensitive: Boolean(qb.attrs.caseSensitive),
      tolerance: typeof qb.attrs.tolerance === 'number' ? qb.attrs.tolerance : 0,
      placeholder: typeof qb.attrs.placeholder === 'string' ? qb.attrs.placeholder : '',
      explanation: explanationBlocks[0] ? dedentBlock(explanationBlocks[0].inner) : '',
    };
  });

  return model;
}
