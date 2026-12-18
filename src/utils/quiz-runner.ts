/* global document, window, console, CustomEvent, MouseEvent, KeyboardEvent, PointerEvent, ParentNode, HTMLElement, HTMLInputElement, HTMLButtonElement, HTMLSelectElement, HTMLProgressElement, HTMLDialogElement */
/**
 * Client-side QuizRunner engine.
 * Imported only on pages rendering `<Quiz>` or `/quiz-designer`.
 */

import { ensureGlobalFocusModeListeners, setFocusModeElement } from './focus-mode';
import {
  completeAttemptAndUpdateSummary,
  createAttemptId,
  getAttemptsForQuiz,
  getInProgressAttempt,
  getQuizSummary,
  resetQuizProgress,
  saveAttempt,
  type AttemptPracticeMode,
  type QuizAttemptRecord,
  type QuizSummaryRecord,
} from './quiz-db';
import {
  computeQuizVersion,
  decodeQuizPayload,
  gradeAttempt,
  gradeQuestion,
  isQuestionAnswered,
  shuffleArray,
  type GradeResult,
  type MatchPairMeta,
  type PerPageOption,
  type QuestionMeta,
  type QuestionType,
  type QuizConfig,
  type TextConfigMeta,
} from './quiz-engine';

export interface QuizI18nStrings {
  score: string;
  pts: string;
  question: string;
  of: string;
  page: string;
  perPage: string;
  all: string;
  previous: string;
  next: string;
  checkAnswer: string;
  submitQuiz: string;
  pauseTimer: string;
  resumeTimer: string;
  pausedTitle: string;
  pausedBody: string;
  timeRemaining: string;
  questionTimeLeft: string;
  timesUp: string;
  correct: string;
  partial: string;
  incorrect: string;
  unanswered: string;
  flagged: string;
  flag: string;
  unflag: string;
  explanation: string;
  answerPlaceholder: string;
  selectMatch: string;
  moveUp: string;
  moveDown: string;
  summaryTitle: string;
  passed: string;
  needsReview: string;
  bestScore: string;
  lastScore: string;
  attemptsUsed: string;
  retakeFull: string;
  practiceMissed: string;
  practiceFlagged: string;
  resetProgress: string;
  resetConfirm: string;
  submitConfirm: string;
  cancel: string;
  confirmSubmitTitle: string;
  confirmSubmitAnswered: string;
  confirmResetTitle: string;
  focusMode: string;
  exitFocus: string;
  retriesExhausted: string;
  filterAll: string;
  filterIncorrect: string;
  filterFlagged: string;
  navigator: string;
  navigatorHint: string;
  legendCurrent: string;
  legendAnswered: string;
  matchHint: string;
  matchSelectLeftFirst: string;
  orderHint: string;
  multipleHint: string;
  selectBeforeCheck: string;
  acceptedAnswers: string;
  correctPairs: string;
  correctOrder: string;
  unpair: string;
  selecting: string;
  versionResetNotice: string;
  skipBlockedNotice: string;
  practiceModeBadge: string;
  attemptLabel: string;
}

interface ParsedQuestionDom {
  meta: QuestionMeta;
  el: HTMLElement;
  promptEl: HTMLElement;
  interactiveEl: HTMLElement;
  explanationEl: HTMLElement | null;
  optionEls: Map<string, HTMLElement>;
  optionInputs: Map<string, HTMLInputElement>;
  matchLeftEls: Map<string, HTMLElement>;
  matchRightEls: Map<string, HTMLElement>;
  textInputEl: HTMLInputElement | null;
  statusBadgeEl: HTMLElement | null;
  numBadgeEl: HTMLElement | null;
  ptsBadgeEl: HTMLElement | null;
  flagBtnEl: HTMLButtonElement | null;
  checkBtnEl: HTMLButtonElement | null;
  feedbackBannerEl: HTMLElement;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function dispatchReveal(): void {
  document.dispatchEvent(new CustomEvent('chirpy:reveal'));
}

class QuizInstance {
  private root: HTMLElement;
  private config: QuizConfig;
  private i18n: QuizI18nStrings;
  private ephemeral: boolean;

  private allQuestions: ParsedQuestionDom[] = [];
  private questionMap = new Map<string, ParsedQuestionDom>();

  private attempt!: QuizAttemptRecord;
  private summary: QuizSummaryRecord | null = null;
  private reviewFilter: 'all' | 'incorrect' | 'flagged' = 'all';
  private activeMatchLeftId: string | null = null;
  private timerInterval: number | null = null;
  private questionTimerInterval: number | null = null;
  private questionTimeRemaining = 0;
  private tickCounter = 0;

  // Root UI elements
  private questionsHost: HTMLElement;
  private historyBanner: HTMLElement;
  private liveScoreEl: HTMLElement;
  private attemptBadgeEl: HTMLElement;
  private practiceBadgeEl: HTMLElement;
  private timerBoxEl: HTMLElement;
  private timerTextEl: HTMLElement;
  private pauseBtnEl: HTMLButtonElement;
  private perPageSelectEl: HTMLSelectElement;
  private progressBarEl: HTMLProgressElement;
  private navPillsEl: HTMLElement;
  private noticeEl: HTMLElement;
  private pausedOverlayEl: HTMLElement;
  private resumeBtnEl: HTMLButtonElement;
  private footerEl: HTMLElement;
  private prevBtnEl: HTMLButtonElement;
  private nextBtnEl: HTMLButtonElement;
  private pageInfoEl: HTMLElement;
  private submitBtnEl: HTMLButtonElement;
  private resetBtnEl: HTMLButtonElement;
  private summaryEl: HTMLElement;
  private dialogEl: HTMLDialogElement | null;
  private dialogTitleEl: HTMLElement | null;
  private dialogBodyEl: HTMLElement | null;
  private dialogConfirmBtnEl: HTMLButtonElement | null;
  private focusBtnEl: HTMLButtonElement | null;

  constructor(root: HTMLElement, config: QuizConfig, i18n: QuizI18nStrings) {
    this.root = root;
    this.config = config;
    this.i18n = i18n;
    this.ephemeral = root.dataset.quizEphemeral === 'true';

    this.questionsHost = root.querySelector('[data-quiz-questions]') as HTMLElement;
    this.historyBanner = root.querySelector('[data-quiz-history-banner]') as HTMLElement;
    this.liveScoreEl = root.querySelector('[data-quiz-live-score]') as HTMLElement;
    this.attemptBadgeEl = root.querySelector('[data-quiz-attempt-badge]') as HTMLElement;
    this.practiceBadgeEl = root.querySelector('[data-quiz-practice-badge]') as HTMLElement;
    this.timerBoxEl = root.querySelector('[data-quiz-timer-box]') as HTMLElement;
    this.timerTextEl = root.querySelector('[data-quiz-timer-text]') as HTMLElement;
    this.pauseBtnEl = root.querySelector('[data-quiz-pause]') as HTMLButtonElement;
    this.perPageSelectEl = root.querySelector('[data-quiz-per-page]') as HTMLSelectElement;
    this.progressBarEl = root.querySelector('[data-quiz-progress]') as HTMLProgressElement;
    this.navPillsEl = root.querySelector('[data-quiz-nav-pills]') as HTMLElement;
    this.noticeEl = root.querySelector('[data-quiz-notice]') as HTMLElement;
    this.pausedOverlayEl = root.querySelector('[data-quiz-paused-overlay]') as HTMLElement;
    this.resumeBtnEl = root.querySelector('[data-quiz-resume]') as HTMLButtonElement;
    this.footerEl = root.querySelector('[data-quiz-footer]') as HTMLElement;
    this.prevBtnEl = root.querySelector('[data-quiz-prev]') as HTMLButtonElement;
    this.nextBtnEl = root.querySelector('[data-quiz-next]') as HTMLButtonElement;
    this.pageInfoEl = root.querySelector('[data-quiz-page-info]') as HTMLElement;
    this.submitBtnEl = root.querySelector('[data-quiz-submit]') as HTMLButtonElement;
    this.resetBtnEl = root.querySelector('[data-quiz-reset]') as HTMLButtonElement;
    this.summaryEl = root.querySelector('[data-quiz-summary]') as HTMLElement;
    this.dialogEl = root.querySelector<HTMLDialogElement>('[data-quiz-dialog]');
    this.dialogTitleEl = this.dialogEl?.querySelector('[data-quiz-dialog-title]') ?? null;
    this.dialogBodyEl = this.dialogEl?.querySelector('[data-quiz-dialog-body]') ?? null;
    this.dialogConfirmBtnEl =
      this.dialogEl?.querySelector<HTMLButtonElement>('[data-quiz-dialog-confirm]') ?? null;
    this.focusBtnEl = root.querySelector<HTMLButtonElement>('[data-quiz-focus-toggle]');

    this.setupDialogLightDismissFallback();

    this.parseDomQuestions();
    this.config.version = computeQuizVersion(this.allQuestions.map((q) => q.meta));
    void this.bootstrap().catch((err) => {
      console.error('Quiz bootstrap error:', err);
    });
  }

  private parseDomQuestions(): void {
    const qEls = Array.from(
      this.questionsHost.querySelectorAll<HTMLElement>(':scope > .chirpy-quiz-question'),
    );

    qEls.forEach((qEl, idx) => {
      const id = qEl.dataset.qId || `q${idx + 1}`;
      const type = (qEl.dataset.qType || 'single') as QuestionType;
      const ptsAttr = Number(qEl.dataset.qPoints);
      const points =
        Number.isFinite(ptsAttr) && qEl.dataset.qPoints !== undefined && qEl.dataset.qPoints !== ''
          ? ptsAttr
          : this.config.defaultPoints;
      const multipleScoring =
        (qEl.dataset.qMultipleScoring as QuizConfig['multipleScoring'] | undefined) ||
        this.config.multipleScoring;

      const bodyEl = qEl.querySelector('.chirpy-quiz-body') as HTMLElement;
      const promptEl = document.createElement('div');
      promptEl.className = 'chirpy-quiz-prompt space-y-2 mb-4 min-w-0';
      const interactiveEl = document.createElement('div');
      interactiveEl.className = 'chirpy-quiz-interactive space-y-2.5 min-w-0';

      let explanationEl: HTMLElement | null = null;
      const optionEls = new Map<string, HTMLElement>();
      const optionInputs = new Map<string, HTMLInputElement>();
      const matchLeftEls = new Map<string, HTMLElement>();
      const matchRightEls = new Map<string, HTMLElement>();
      const correctIds: string[] = [];
      const orderEntries: Array<{ id: string; order: number }> = [];
      const matchPairs: MatchPairMeta[] = [];

      const rawChildren = Array.from(bodyEl.childNodes);
      for (const node of rawChildren) {
        if (node instanceof HTMLElement) {
          if (node.classList.contains('chirpy-quiz-option')) {
            const optId = node.dataset.optId || `opt-${optionEls.size + 1}`;
            const keyPayload = decodeQuizPayload<{ c?: boolean; o?: number }>(
              node.dataset.optKey ?? '',
            );
            if (keyPayload?.c) correctIds.push(optId);
            orderEntries.push({
              id: optId,
              order: keyPayload?.o && keyPayload.o > 0 ? keyPayload.o : optionEls.size + 1,
            });
            optionEls.set(optId, node);
            continue;
          }
          if (node.classList.contains('chirpy-quiz-match-pair')) {
            const pairId = node.dataset.pairId || `p-${matchPairs.length + 1}`;
            const pairPayload = decodeQuizPayload<{ r?: string }>(node.dataset.pairKey ?? '');
            const rightId = pairPayload?.r ?? pairId;
            matchPairs.push({ id: pairId, rightId });
            const leftPart = node.querySelector<HTMLElement>('.chirpy-quiz-match-left');
            const rightPart = node.querySelector<HTMLElement>('.chirpy-quiz-match-right');
            if (leftPart) {
              leftPart.dataset.pairId = pairId;
              matchLeftEls.set(pairId, leftPart);
            }
            if (rightPart) {
              rightPart.dataset.rightId = rightId;
              matchRightEls.set(rightId, rightPart);
            }
            node.remove();
            continue;
          }
          if (node.classList.contains('chirpy-quiz-explanation')) {
            explanationEl = node;
            continue;
          }
        }
        promptEl.appendChild(node);
      }

      bodyEl.replaceChildren(promptEl, interactiveEl);

      const feedbackBannerEl = document.createElement('div');
      feedbackBannerEl.className = 'chirpy-quiz-q-feedback hidden mt-3';
      bodyEl.appendChild(feedbackBannerEl);

      if (explanationEl) {
        explanationEl.classList.add('hidden');
        bodyEl.appendChild(explanationEl);
      }

      let textConfig: TextConfigMeta | undefined;
      let textInputEl: HTMLInputElement | null = null;
      if (type === 'text') {
        const decodedText = decodeQuizPayload<TextConfigMeta & { placeholder?: string }>(
          qEl.dataset.qText ?? '',
        );
        textConfig = {
          accepted: decodedText?.accepted ?? [],
          match: decodedText?.match ?? 'exact',
          caseSensitive: Boolean(decodedText?.caseSensitive),
          tolerance: decodedText?.tolerance ?? 0,
        };
        textInputEl = document.createElement('input');
        textInputEl.type = 'text';
        textInputEl.name = `${this.config.storageKey}__${id}`;
        textInputEl.className = 'input input-bordered w-full';
        textInputEl.placeholder = decodedText?.placeholder || this.i18n.answerPlaceholder;
        textInputEl.setAttribute('aria-label', `${this.i18n.question} ${idx + 1}`);
        interactiveEl.appendChild(textInputEl);
      }

      const correctOrder = [...orderEntries].sort((a, b) => a.order - b.order).map((e) => e.id);

      const meta: QuestionMeta = {
        id,
        type,
        points,
        multipleScoring,
        correctIds,
        correctOrder,
        matchPairs,
        textConfig,
      };

      const parsed: ParsedQuestionDom = {
        meta,
        el: qEl,
        promptEl,
        interactiveEl,
        explanationEl,
        optionEls,
        optionInputs,
        matchLeftEls,
        matchRightEls,
        textInputEl,
        statusBadgeEl: qEl.querySelector('[data-q-status]'),
        numBadgeEl: qEl.querySelector('[data-q-num]'),
        ptsBadgeEl: qEl.querySelector('[data-q-pts]'),
        flagBtnEl: qEl.querySelector('[data-q-flag]'),
        checkBtnEl: qEl.querySelector('[data-q-check]'),
        feedbackBannerEl,
      };

      this.allQuestions.push(parsed);
      this.questionMap.set(id, parsed);
    });
  }

  private async bootstrap(): Promise<void> {
    this.setupPerPageOptions();
    this.bindGlobalEvents();

    if (!this.ephemeral) {
      this.summary = await getQuizSummary(this.config.storageKey);
      const inProgress = await getInProgressAttempt(this.config.storageKey);

      if (inProgress) {
        if (inProgress.quizVersion !== this.config.version) {
          this.showNotice(this.i18n.versionResetNotice, 'warning');
          await this.startNewAttempt('full', []);
        } else {
          this.attempt = inProgress;
          this.checkStrictTimerExpiryOnLoad();
        }
      } else if (this.retriesExhausted()) {
        const all = await getAttemptsForQuiz(this.config.storageKey);
        if (all[0]) {
          this.attempt = all[0];
        } else {
          await this.startNewAttempt('full', []);
        }
      } else {
        await this.startNewAttempt('full', []);
      }
    } else {
      await this.startNewAttempt('full', []);
    }

    this.applyAttemptToDom();
    this.renderAll();
    this.startTimers();
  }

  private setupPerPageOptions(): void {
    this.perPageSelectEl.replaceChildren();
    const opts = this.config.perPageOptions.length
      ? this.config.perPageOptions
      : [1, 5, 10, 'all' as const];

    for (const val of opts) {
      const opt = document.createElement('option');
      opt.value = String(val);
      opt.textContent = val === 'all' ? this.i18n.all : String(val);
      this.perPageSelectEl.appendChild(opt);
    }

    if (this.config.questionTimeLimit > 0) {
      this.perPageSelectEl.value = '1';
      this.perPageSelectEl.disabled = true;
    }
  }

  private checkStrictTimerExpiryOnLoad(): void {
    if (
      this.config.timeLimit > 0 &&
      this.config.timerMode === 'strict' &&
      this.attempt.deadlineAt &&
      Date.now() >= this.attempt.deadlineAt &&
      this.attempt.status === 'in_progress'
    ) {
      if (this.config.onTimeout === 'auto-submit') {
        void this.finishAttempt('timed_out');
      }
    }
  }

  private async startNewAttempt(
    practiceMode: AttemptPracticeMode,
    subsetIds: string[],
  ): Promise<void> {
    this.activeMatchLeftId = null;
    this.hideNotice();

    const baseIds =
      subsetIds.length > 0
        ? subsetIds.filter((id) => this.questionMap.has(id))
        : this.allQuestions.map((q) => q.meta.id);

    const questionOrder = this.config.shuffleQuestions ? shuffleArray(baseIds) : [...baseIds];
    const optionOrders: Record<string, string[]> = {};

    for (const qId of questionOrder) {
      const q = this.questionMap.get(qId);
      if (!q) continue;

      if (q.meta.type === 'match') {
        const rightIds = Array.from(q.matchRightEls.keys());
        optionOrders[qId] = shuffleArray(rightIds);
      } else if (q.optionEls.size > 0) {
        const optIds = Array.from(q.optionEls.keys());
        const shouldShuffle =
          q.meta.type === 'order' ? true : this.config.shuffleOptions && q.meta.type !== 'boolean';
        optionOrders[qId] = shouldShuffle ? shuffleArray(optIds) : optIds;
      }
    }

    const now = Date.now();
    const effectivePerPage: PerPageOption =
      this.config.questionTimeLimit > 0 ? 1 : this.config.questionsPerPage;
    const prevAttempts = this.summary?.attemptsUsed ?? 0;
    const maxScore = questionOrder.reduce(
      (acc, qId) => acc + (this.questionMap.get(qId)?.meta.points ?? 0),
      0,
    );

    this.attempt = {
      attemptId: createAttemptId(this.config.storageKey),
      storageKey: this.config.storageKey,
      quizVersion: this.config.version,
      practiceMode,
      attemptNumber: practiceMode === 'full' ? prevAttempts + 1 : Math.max(1, prevAttempts),
      status: 'in_progress',
      startedAt: now,
      deadlineAt:
        this.config.timeLimit > 0 && this.config.timerMode === 'strict'
          ? now + this.config.timeLimit * 1000
          : null,
      paused: false,
      pausedAt: null,
      totalPausedMs: 0,
      elapsedActiveMs: 0,
      completedAt: null,
      questionOrder,
      optionOrders,
      answers: {},
      checkedIds: [],
      flaggedIds: [],
      currentPage: 0,
      perPagePreference: effectivePerPage,
      score: 0,
      maxScore,
      percentage: 0,
      passed: false,
      missedIds: [],
    };

    if (!this.ephemeral) {
      await saveAttempt(this.attempt);
    }
  }

  private activeQuestions(): ParsedQuestionDom[] {
    return this.attempt.questionOrder
      .map((id) => this.questionMap.get(id))
      .filter((q): q is ParsedQuestionDom => Boolean(q));
  }

  private applyAttemptToDom(): void {
    const activeSet = new Set(this.attempt.questionOrder);
    for (const q of this.allQuestions) {
      if (!activeSet.has(q.meta.id)) {
        q.el.classList.add('hidden');
      }
    }

    for (const qId of this.attempt.questionOrder) {
      const q = this.questionMap.get(qId);
      if (!q) continue;
      this.questionsHost.appendChild(q.el);
      this.buildQuestionInteractiveUi(q);
    }
  }

  private buildQuestionInteractiveUi(q: ParsedQuestionDom): void {
    const type = q.meta.type;
    if (type === 'text') {
      if (q.textInputEl) {
        const val = this.attempt.answers[q.meta.id];
        q.textInputEl.value = typeof val === 'string' ? val : '';
      }
      return;
    }

    q.interactiveEl.replaceChildren();

    if (type === 'match') {
      this.buildMatchUi(q);
      return;
    }

    if (type === 'multiple') {
      const hint = document.createElement('p');
      hint.className = 'text-base-content/65 mb-2 text-xs';
      hint.textContent = this.i18n.multipleHint;
      q.interactiveEl.appendChild(hint);
    } else if (type === 'order') {
      const hint = document.createElement('p');
      hint.className = 'text-base-content/65 mb-2 text-xs';
      hint.textContent = this.i18n.orderHint;
      q.interactiveEl.appendChild(hint);
    }

    const order =
      type === 'order' && Array.isArray(this.attempt.answers[q.meta.id])
        ? (this.attempt.answers[q.meta.id] as string[])
        : (this.attempt.optionOrders[q.meta.id] ?? Array.from(q.optionEls.keys()));

    if (type !== 'order') {
      q.optionInputs.clear();
    }

    order.forEach((optId, idx) => {
      const optEl = q.optionEls.get(optId);
      if (!optEl) return;

      const ctrl = optEl.querySelector('[data-opt-control]') as HTMLElement;
      ctrl.replaceChildren();

      if (type === 'order') {
        const badge = document.createElement('span');
        badge.className = 'badge badge-sm badge-neutral font-mono';
        badge.textContent = `#${idx + 1}`;
        ctrl.appendChild(badge);

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'btn btn-ghost btn-xs px-1.5';
        upBtn.textContent = '↑';
        upBtn.title = this.i18n.moveUp;
        upBtn.setAttribute('aria-label', this.i18n.moveUp);
        upBtn.disabled = idx === 0 || this.isQuestionLocked(q.meta.id);
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.moveOrderItem(q, idx, -1);
        });

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'btn btn-ghost btn-xs px-1.5';
        downBtn.textContent = '↓';
        downBtn.title = this.i18n.moveDown;
        downBtn.setAttribute('aria-label', this.i18n.moveDown);
        downBtn.disabled = idx === order.length - 1 || this.isQuestionLocked(q.meta.id);
        downBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.moveOrderItem(q, idx, 1);
        });

        ctrl.append(upBtn, downBtn);
        optEl.onclick = null;
      } else {
        const input = document.createElement('input');
        input.type = type === 'multiple' ? 'checkbox' : 'radio';
        input.name = `${this.config.storageKey}__${q.meta.id}`;
        input.value = optId;
        input.className =
          type === 'multiple'
            ? 'checkbox checkbox-primary checkbox-sm'
            : 'radio radio-primary radio-sm';
        input.checked = this.isOptionSelected(q.meta.id, optId);
        input.disabled = this.isQuestionLocked(q.meta.id);
        input.setAttribute('aria-label', optId);
        q.optionInputs.set(optId, input);
        ctrl.appendChild(input);

        optEl.onclick = (e: MouseEvent) => {
          if (this.isQuestionLocked(q.meta.id)) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest('a, button, .copy')) return;
          this.toggleOption(q, optId);
        };
      }

      q.interactiveEl.appendChild(optEl);
    });
  }

  private syncOptionInputs(q: ParsedQuestionDom): void {
    const locked = this.isQuestionLocked(q.meta.id);
    for (const [optId, input] of q.optionInputs.entries()) {
      input.checked = this.isOptionSelected(q.meta.id, optId);
      input.disabled = locked;
    }
  }

  private buildMatchUi(q: ParsedQuestionDom): void {
    // Always clear previous render so clicking cards never duplicates grids.
    q.interactiveEl.replaceChildren();

    const hint = document.createElement('p');
    hint.className = 'text-base-content/65 mb-2 text-xs';
    hint.textContent = this.i18n.matchHint;
    q.interactiveEl.appendChild(hint);

    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 gap-3 md:grid-cols-2';

    const leftCol = document.createElement('div');
    leftCol.className = 'min-w-0 space-y-2';
    const rightCol = document.createElement('div');
    rightCol.className = 'min-w-0 space-y-2';

    const currentMap =
      (this.attempt.answers[q.meta.id] as Record<string, string> | undefined) ?? {};
    const rightOrder = this.attempt.optionOrders[q.meta.id] ?? Array.from(q.matchRightEls.keys());

    const locked = this.isQuestionLocked(q.meta.id);
    const leftEntries = Array.from(q.matchLeftEls.entries());

    leftEntries.forEach(([pairId, leftEl], idx) => {
      const card = document.createElement('div');
      const isSelected = this.activeMatchLeftId === `${q.meta.id}:${pairId}`;
      const assignedRight = currentMap[pairId];
      const assignedIndex = assignedRight ? rightOrder.indexOf(assignedRight) : -1;

      card.className = [
        'chirpy-quiz-match-card border-base-300 bg-base-100 min-w-0 rounded-lg border p-3 transition',
        locked ? 'opacity-90' : 'cursor-pointer',
        isSelected
          ? 'ring-2 ring-primary border-primary bg-primary/5'
          : assignedIndex >= 0
            ? 'border-primary/60'
            : 'hover:border-primary/60',
      ].join(' ');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-pressed', String(isSelected));
      card.tabIndex = locked ? -1 : 0;

      const header = document.createElement('div');
      header.className = 'mb-1.5 flex items-center justify-between gap-2 text-xs';
      const label = document.createElement('span');
      label.className = 'badge badge-sm badge-neutral font-mono';
      label.textContent = `#${idx + 1}`;
      header.appendChild(label);

      const rightHeaderGroup = document.createElement('div');
      rightHeaderGroup.className = 'flex items-center gap-1';

      if (isSelected) {
        const selBadge = document.createElement('span');
        selBadge.className = 'badge badge-xs badge-primary';
        selBadge.textContent = this.i18n.selecting;
        rightHeaderGroup.appendChild(selBadge);
      }

      if (assignedIndex >= 0) {
        const mappedBadge = document.createElement('span');
        mappedBadge.className = 'badge badge-sm badge-primary font-mono';
        mappedBadge.textContent = `→ ${String.fromCharCode(65 + assignedIndex)}`;
        rightHeaderGroup.appendChild(mappedBadge);

        if (!locked) {
          const unlinkBtn = document.createElement('button');
          unlinkBtn.type = 'button';
          unlinkBtn.className = 'btn btn-ghost btn-xs h-5 min-h-0 px-1 text-error';
          unlinkBtn.textContent = '×';
          unlinkBtn.title = this.i18n.unpair;
          unlinkBtn.setAttribute('aria-label', this.i18n.unpair);
          unlinkBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const updated = { ...currentMap };
            delete updated[pairId];
            this.attempt.answers[q.meta.id] = updated;
            void this.persistInProgress();
            this.buildMatchUi(q);
            this.renderQuestionState(q);
            this.renderHeaderAndNav();
            dispatchReveal();
          });
          rightHeaderGroup.appendChild(unlinkBtn);
        }
      }

      header.appendChild(rightHeaderGroup);
      card.appendChild(header);
      card.appendChild(leftEl.cloneNode(true));

      if (!locked) {
        const selectLeft = () => {
          this.hideNotice();
          const key = `${q.meta.id}:${pairId}`;
          this.activeMatchLeftId = this.activeMatchLeftId === key ? null : key;
          this.buildMatchUi(q);
          dispatchReveal();
        };
        card.addEventListener('click', (e) => {
          if ((e.target as HTMLElement)?.closest('a, button, .copy')) return;
          selectLeft();
        });
        card.addEventListener('keydown', (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            selectLeft();
          }
        });
      }

      leftCol.appendChild(card);
    });

    rightOrder.forEach((rightId, idx) => {
      const rightEl = q.matchRightEls.get(rightId);
      if (!rightEl) return;

      const pairedLeftIdx = leftEntries.findIndex(([pairId]) => currentMap[pairId] === rightId);
      const card = document.createElement('div');
      card.className = [
        'chirpy-quiz-match-card border-base-300 bg-base-100 min-w-0 rounded-lg border p-3 transition',
        locked ? 'opacity-90' : 'cursor-pointer',
        pairedLeftIdx >= 0 ? 'border-primary/60 bg-primary/5' : 'hover:border-primary/60',
      ].join(' ');
      card.setAttribute('role', 'button');
      card.tabIndex = locked ? -1 : 0;

      const header = document.createElement('div');
      header.className = 'mb-1.5 flex items-center justify-between gap-2 text-xs';
      const letter = document.createElement('span');
      letter.className = 'badge badge-sm badge-outline font-mono';
      letter.textContent = String.fromCharCode(65 + idx);
      header.appendChild(letter);

      if (pairedLeftIdx >= 0) {
        const mappedBadge = document.createElement('span');
        mappedBadge.className = 'badge badge-sm badge-primary font-mono';
        mappedBadge.textContent = `← #${pairedLeftIdx + 1}`;
        header.appendChild(mappedBadge);
      }

      card.appendChild(header);
      card.appendChild(rightEl.cloneNode(true));

      if (!locked) {
        const assignRight = () => {
          if (!this.activeMatchLeftId?.startsWith(`${q.meta.id}:`)) {
            this.showNotice(this.i18n.matchSelectLeftFirst, 'info');
            return;
          }
          this.hideNotice();
          const leftPairId = this.activeMatchLeftId.split(':')[1];
          const updated: Record<string, string> = {};
          // Enforce 1-to-1 matching: clear any previous left item pointing to this rightId.
          for (const [k, v] of Object.entries(currentMap)) {
            if (v !== rightId) updated[k] = v;
          }
          updated[leftPairId] = rightId;
          this.attempt.answers[q.meta.id] = updated;
          this.activeMatchLeftId = null;
          void this.persistInProgress();
          this.buildMatchUi(q);
          this.renderQuestionState(q);
          this.renderHeaderAndNav();
          dispatchReveal();
        };
        card.addEventListener('click', (e) => {
          if ((e.target as HTMLElement)?.closest('a, button, .copy')) return;
          assignRight();
        });
        card.addEventListener('keydown', (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            assignRight();
          }
        });
      }

      rightCol.appendChild(card);
    });

    grid.append(leftCol, rightCol);
    q.interactiveEl.appendChild(grid);
  }

  private moveOrderItem(q: ParsedQuestionDom, index: number, delta: number): void {
    if (this.isQuestionLocked(q.meta.id)) return;
    const current =
      (this.attempt.answers[q.meta.id] as string[] | undefined) ??
      this.attempt.optionOrders[q.meta.id] ??
      Array.from(q.optionEls.keys());
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= current.length) return;

    const copy = [...current];
    [copy[index], copy[nextIdx]] = [copy[nextIdx], copy[index]];
    this.attempt.answers[q.meta.id] = copy;
    this.attempt.optionOrders[q.meta.id] = copy;
    this.hideNotice();
    void this.persistInProgress();
    this.buildQuestionInteractiveUi(q);
    this.renderQuestionState(q);
    this.renderHeaderAndNav();
    dispatchReveal();
  }

  private isOptionSelected(qId: string, optId: string): boolean {
    const ans = this.attempt.answers[qId];
    if (Array.isArray(ans)) return ans.includes(optId);
    return ans === optId;
  }

  private toggleOption(q: ParsedQuestionDom, optId: string): void {
    if (this.isQuestionLocked(q.meta.id)) return;
    this.hideNotice();

    if (q.meta.type === 'multiple') {
      const prev = Array.isArray(this.attempt.answers[q.meta.id])
        ? [...(this.attempt.answers[q.meta.id] as string[])]
        : [];
      const idx = prev.indexOf(optId);
      if (idx >= 0) prev.splice(idx, 1);
      else prev.push(optId);
      this.attempt.answers[q.meta.id] = prev;
    } else {
      this.attempt.answers[q.meta.id] = optId;
    }

    void this.persistInProgress();
    this.syncOptionInputs(q);
    this.renderQuestionState(q);
    this.renderHeaderAndNav();
  }

  private isQuestionLocked(qId: string): boolean {
    if (this.attempt.status !== 'in_progress') return true;
    if (this.attempt.paused) return true;
    if (this.config.feedback === 'immediate' && this.config.lockChecked) {
      return this.attempt.checkedIds.includes(qId);
    }
    return false;
  }

  private isQuestionRevealed(qId: string): boolean {
    if (this.attempt.status !== 'in_progress') return true;
    return this.config.feedback === 'immediate' && this.attempt.checkedIds.includes(qId);
  }

  private bindGlobalEvents(): void {
    for (const q of this.allQuestions) {
      q.textInputEl?.addEventListener('input', () => {
        if (this.isQuestionLocked(q.meta.id)) return;
        this.hideNotice();
        this.attempt.answers[q.meta.id] = q.textInputEl?.value ?? '';
        void this.persistInProgress();
        this.renderQuestionState(q);
        this.renderHeaderAndNav();
      });

      q.textInputEl?.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter' && this.config.feedback === 'immediate') {
          e.preventDefault();
          this.checkSingleQuestion(q);
        }
      });

      q.flagBtnEl?.addEventListener('click', () => {
        if (!this.config.allowFlagging) return;
        const idx = this.attempt.flaggedIds.indexOf(q.meta.id);
        if (idx >= 0) this.attempt.flaggedIds.splice(idx, 1);
        else this.attempt.flaggedIds.push(q.meta.id);
        void this.persistInProgress();
        this.renderQuestionState(q);
        this.renderHeaderAndNav();
      });

      q.checkBtnEl?.addEventListener('click', () => {
        this.checkSingleQuestion(q);
      });
    }

    this.perPageSelectEl.addEventListener('change', () => {
      const raw = this.perPageSelectEl.value;
      const nextPerPage: PerPageOption = raw === 'all' ? 'all' : Math.max(1, Number(raw) || 5);
      const oldPerPage = this.effectivePerPage();
      const firstVisibleIdx = oldPerPage === 'all' ? 0 : this.attempt.currentPage * oldPerPage;
      this.attempt.perPagePreference = nextPerPage;
      this.attempt.currentPage =
        nextPerPage === 'all' ? 0 : Math.floor(firstVisibleIdx / nextPerPage);
      void this.persistInProgress();
      this.renderAll();
    });

    this.prevBtnEl.addEventListener('click', () => {
      if (this.attempt.currentPage > 0) {
        this.hideNotice();
        this.attempt.currentPage--;
        this.resetQuestionTimerIfActive();
        void this.persistInProgress();
        this.renderAll();
        this.scrollToQuizTop(true);
      }
    });

    this.nextBtnEl.addEventListener('click', () => {
      if (!this.canAdvanceFromCurrentPage()) {
        this.showNotice(this.i18n.skipBlockedNotice, 'warning');
        return;
      }
      const totalPages = this.totalPages();
      if (this.attempt.currentPage < totalPages - 1) {
        this.hideNotice();
        this.attempt.currentPage++;
        this.resetQuestionTimerIfActive();
        void this.persistInProgress();
        this.renderAll();
        this.scrollToQuizTop(true);
      }
    });

    this.submitBtnEl.addEventListener('click', () => {
      void (async () => {
        const active = this.activeQuestions();
        const answeredCount = active.filter((q) =>
          isQuestionAnswered(
            q.meta.type,
            this.attempt.answers[q.meta.id],
            q.meta.matchPairs?.length ?? 0,
          ),
        ).length;
        const body = (this.i18n.confirmSubmitAnswered || this.i18n.submitConfirm)
          .replace('{answered}', String(answeredCount))
          .replace('{total}', String(active.length));

        const confirmed = await this.openConfirmDialog({
          title: this.i18n.confirmSubmitTitle || this.i18n.submitQuiz,
          body,
          confirmLabel: this.i18n.submitQuiz,
          confirmVariant: 'primary',
        });
        if (!confirmed) return;

        // For any untouched order question submitted intentionally, grade its current displayed order
        for (const q of active) {
          if (q.meta.type === 'order' && !this.attempt.answers[q.meta.id]) {
            this.attempt.answers[q.meta.id] =
              this.attempt.optionOrders[q.meta.id] ?? Array.from(q.optionEls.keys());
          }
        }
        await this.finishAttempt('completed');
      })();
    });

    this.pauseBtnEl.addEventListener('click', () => this.togglePause());
    this.resumeBtnEl.addEventListener('click', () => this.togglePause());

    this.resetBtnEl.addEventListener('click', () => {
      if (!this.config.allowReset) return;
      void (async () => {
        const confirmed = await this.openConfirmDialog({
          title: this.i18n.confirmResetTitle || this.i18n.resetProgress,
          body: this.i18n.resetConfirm,
          confirmLabel: this.i18n.resetProgress,
          confirmVariant: 'error',
        });
        if (!confirmed) return;
        await this.handleFullReset();
      })();
    });

    this.focusBtnEl?.addEventListener('click', () => {
      if (!this.config.allowFocusMode) return;
      const isActive = this.root.dataset.embedFocused === 'true';
      this.setFocusMode(!isActive);
    });

    ensureGlobalFocusModeListeners();

    // Save active timer progress when hiding/leaving tab so pauseable timers never drift.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void this.persistInProgress();
      }
    });
    window.addEventListener('pagehide', () => {
      void this.persistInProgress();
    });
  }

  private canAdvanceFromCurrentPage(): boolean {
    if (this.config.allowSkip || this.attempt.status !== 'in_progress') return true;
    const visible = this.visibleQuestionsOnCurrentPage();
    return visible.every((q) =>
      isQuestionAnswered(
        q.meta.type,
        this.attempt.answers[q.meta.id],
        q.meta.matchPairs?.length ?? 0,
      ),
    );
  }

  private checkSingleQuestion(q: ParsedQuestionDom): void {
    if (this.attempt.status !== 'in_progress') return;

    if (q.meta.type === 'order' && !this.attempt.answers[q.meta.id]) {
      this.attempt.answers[q.meta.id] =
        this.attempt.optionOrders[q.meta.id] ?? Array.from(q.optionEls.keys());
    }

    const answered = isQuestionAnswered(
      q.meta.type,
      this.attempt.answers[q.meta.id],
      q.meta.matchPairs?.length ?? 0,
    );
    if (!answered) {
      this.showNotice(this.i18n.selectBeforeCheck, 'info');
      return;
    }

    this.hideNotice();
    if (!this.attempt.checkedIds.includes(q.meta.id)) {
      this.attempt.checkedIds.push(q.meta.id);
    }
    void this.persistInProgress();

    if (q.meta.type === 'match' || q.meta.type === 'order') {
      this.buildQuestionInteractiveUi(q);
    } else {
      this.syncOptionInputs(q);
    }
    this.renderQuestionState(q);
    this.renderHeaderAndNav();

    const active = this.activeQuestions();
    if (active.every((item) => this.attempt.checkedIds.includes(item.meta.id))) {
      void this.finishAttempt('completed');
    } else {
      dispatchReveal();
    }
  }

  private async finishAttempt(status: 'completed' | 'timed_out'): Promise<void> {
    this.stopTimers();
    const activeMetas = this.activeQuestions().map((q) => q.meta);
    const graded = gradeAttempt(activeMetas, this.attempt.answers, this.config.passingScore);

    this.attempt.status = status;
    this.attempt.paused = false;
    this.attempt.completedAt = Date.now();
    this.attempt.elapsedActiveMs = this.computeActiveElapsedMs();
    this.attempt.score = graded.earned;
    this.attempt.maxScore = graded.max;
    this.attempt.percentage = graded.percentage;
    this.attempt.passed = graded.passed;
    this.attempt.missedIds = graded.missedIds;

    if (!this.ephemeral) {
      this.summary = await completeAttemptAndUpdateSummary(this.attempt);
    }

    for (const q of this.activeQuestions()) {
      this.buildQuestionInteractiveUi(q);
    }
    this.renderAll();
  }

  private async handleFullReset(): Promise<void> {
    this.stopTimers();
    this.reviewFilter = 'all';
    if (!this.ephemeral) {
      await resetQuizProgress(this.config.storageKey);
    }
    this.summary = null;
    await this.startNewAttempt('full', []);
    this.applyAttemptToDom();
    this.renderAll();
    this.startTimers();
  }

  private async handleRetake(mode: AttemptPracticeMode): Promise<void> {
    if (mode === 'full' && this.retriesExhausted()) return;
    this.stopTimers();
    this.reviewFilter = 'all';

    let subsetIds: string[] = [];
    if (mode === 'missed') {
      subsetIds =
        this.attempt.missedIds.length > 0
          ? [...this.attempt.missedIds]
          : [...(this.summary?.lastMissedIds ?? [])];
    } else if (mode === 'flagged') {
      subsetIds =
        this.attempt.flaggedIds.length > 0
          ? [...this.attempt.flaggedIds]
          : [...(this.summary?.lastFlaggedIds ?? [])];
    }

    await this.startNewAttempt(mode, subsetIds);
    this.applyAttemptToDom();
    this.renderAll();
    this.startTimers();
    this.scrollToQuizTop(true);
  }

  private retriesExhausted(): boolean {
    if (!Number.isFinite(this.config.maxRetries)) return false;
    const used = this.summary?.attemptsUsed ?? 0;
    return used >= this.config.maxRetries;
  }

  private effectivePerPage(): PerPageOption {
    if (this.config.questionTimeLimit > 0) return 1;
    return this.attempt.perPagePreference;
  }

  private totalPages(): number {
    const active = this.filteredOrActiveQuestions();
    const per = this.effectivePerPage();
    if (per === 'all' || active.length === 0) return 1;
    return Math.ceil(active.length / per);
  }

  private filteredOrActiveQuestions(): ParsedQuestionDom[] {
    const active = this.activeQuestions();
    if (this.attempt.status === 'in_progress' || this.reviewFilter === 'all') {
      return active;
    }
    if (this.reviewFilter === 'incorrect') {
      return active.filter((q) => this.attempt.missedIds.includes(q.meta.id));
    }
    return active.filter((q) => this.attempt.flaggedIds.includes(q.meta.id));
  }

  private visibleQuestionsOnCurrentPage(): ParsedQuestionDom[] {
    const list = this.filteredOrActiveQuestions();
    const per = this.effectivePerPage();
    if (per === 'all') return list;
    const start = this.attempt.currentPage * per;
    return list.slice(start, start + per);
  }

  private computeActiveElapsedMs(): number {
    if (this.config.timerMode === 'strict') {
      const end = this.attempt.completedAt ?? Date.now();
      return Math.max(0, end - this.attempt.startedAt - this.attempt.totalPausedMs);
    }
    return this.attempt.elapsedActiveMs;
  }

  private togglePause(): void {
    if (this.attempt.status !== 'in_progress' || this.config.timerMode !== 'pauseable') return;
    this.attempt.paused = !this.attempt.paused;
    void this.persistInProgress();
    this.renderAll();
  }

  private startTimers(): void {
    this.stopTimers();
    if (this.attempt.status !== 'in_progress') return;

    if (this.config.timeLimit > 0) {
      this.updateTimerDisplay();
      this.timerInterval = window.setInterval(() => {
        if (this.attempt.paused || this.attempt.status !== 'in_progress') return;
        if (this.config.timerMode === 'pauseable') {
          if (document.visibilityState !== 'visible') return;
          this.attempt.elapsedActiveMs += 1000;
          this.tickCounter++;
          if (this.tickCounter % 5 === 0) {
            void this.persistInProgress();
          }
        }
        this.updateTimerDisplay();
      }, 1000);
    }

    if (this.config.questionTimeLimit > 0) {
      this.resetQuestionTimerIfActive();
      this.questionTimerInterval = window.setInterval(() => {
        if (
          this.attempt.paused ||
          this.attempt.status !== 'in_progress' ||
          document.visibilityState !== 'visible'
        ) {
          return;
        }
        this.questionTimeRemaining = Math.max(0, this.questionTimeRemaining - 1);
        this.updateTimerDisplay();
        if (this.questionTimeRemaining <= 0) {
          this.handleQuestionTimeout();
        }
      }, 1000);
    }
  }

  private resetQuestionTimerIfActive(): void {
    if (this.config.questionTimeLimit > 0) {
      this.questionTimeRemaining = this.config.questionTimeLimit;
      this.updateTimerDisplay();
    }
  }

  private handleQuestionTimeout(): void {
    const total = this.totalPages();
    if (this.attempt.currentPage < total - 1) {
      this.attempt.currentPage++;
      this.resetQuestionTimerIfActive();
      void this.persistInProgress();
      this.renderAll();
    } else if (this.config.onTimeout === 'auto-submit') {
      void this.finishAttempt('timed_out');
    } else {
      this.showNotice(this.i18n.timesUp, 'warning');
    }
  }

  private stopTimers(): void {
    if (this.timerInterval !== null) {
      window.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.questionTimerInterval !== null) {
      window.clearInterval(this.questionTimerInterval);
      this.questionTimerInterval = null;
    }
  }

  private updateTimerDisplay(): void {
    const hasQuizTimer = this.config.timeLimit > 0;
    const hasQTimer = this.config.questionTimeLimit > 0;

    if (!hasQuizTimer && !hasQTimer) {
      this.timerBoxEl.classList.add('hidden');
      return;
    }

    this.timerBoxEl.classList.remove('hidden');

    if (hasQuizTimer) {
      const remainingSec =
        this.config.timerMode === 'strict' && this.attempt.deadlineAt
          ? Math.max(0, Math.ceil((this.attempt.deadlineAt - Date.now()) / 1000))
          : Math.max(0, Math.ceil(this.config.timeLimit - this.attempt.elapsedActiveMs / 1000));

      this.timerTextEl.textContent = `${this.i18n.timeRemaining}: ${formatSeconds(remainingSec)}`;
      this.timerBoxEl.classList.toggle('badge-error', remainingSec <= 30);

      if (remainingSec <= 0 && !this.attempt.paused && this.attempt.status === 'in_progress') {
        if (this.config.onTimeout === 'auto-submit') {
          void this.finishAttempt('timed_out');
        } else {
          this.showNotice(this.i18n.timesUp, 'warning');
          this.stopTimers();
        }
      }
    } else if (hasQTimer) {
      this.timerTextEl.textContent = `${this.i18n.questionTimeLeft}: ${formatSeconds(
        this.questionTimeRemaining,
      )}`;
    }

    const canPause = this.config.timerMode === 'pauseable' && this.attempt.status === 'in_progress';
    this.pauseBtnEl.classList.toggle('hidden', !canPause);
    this.pauseBtnEl.textContent = this.attempt.paused
      ? this.i18n.resumeTimer
      : this.i18n.pauseTimer;
  }

  private async persistInProgress(): Promise<void> {
    if (this.ephemeral || this.attempt.status !== 'in_progress') return;
    await saveAttempt(this.attempt);
  }

  private showNotice(msg: string, variant: 'info' | 'warning' | 'error' = 'info'): void {
    this.noticeEl.textContent = msg;
    this.noticeEl.className = `alert alert-${variant} alert-soft mb-4 text-sm`;
    this.noticeEl.classList.remove('hidden');
  }

  private hideNotice(): void {
    this.noticeEl.classList.add('hidden');
  }

  private renderAll(): void {
    this.renderHistoryBanner();
    this.renderHeaderAndNav();
    this.renderVisibleQuestions();
    this.renderSummary();
    this.updateTimerDisplay();
    dispatchReveal();
  }

  private renderHistoryBanner(): void {
    if (!this.summary || this.summary.attemptsUsed === 0) {
      this.historyBanner.classList.add('hidden');
      return;
    }
    this.historyBanner.classList.remove('hidden');
    const s = this.summary;
    const missedCount = s.lastMissedIds.length;
    this.historyBanner.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div class="flex flex-wrap items-center gap-3">
          <span><strong>${this.i18n.bestScore}:</strong> ${s.bestScore}/${s.maxScore} (${s.bestPercentage}%)</span>
          <span><strong>${this.i18n.lastScore}:</strong> ${s.lastScore}/${s.maxScore} (${s.lastPercentage}%)</span>
          <span><strong>${this.i18n.attemptsUsed}:</strong> ${s.attemptsUsed}${
            Number.isFinite(this.config.maxRetries) ? ` / ${this.config.maxRetries}` : ''
          }</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${
            missedCount > 0 &&
            this.attempt.status === 'in_progress' &&
            this.attempt.practiceMode === 'full'
              ? `<button type="button" class="btn btn-xs btn-outline btn-warning" data-history-missed>${this.i18n.practiceMissed} (${missedCount})</button>`
              : ''
          }
        </div>
      </div>
    `;

    this.historyBanner.querySelector('[data-history-missed]')?.addEventListener('click', () => {
      void this.handleRetake('missed');
    });
  }

  private renderHeaderAndNav(): void {
    const active = this.activeQuestions();
    const totalPages = this.totalPages();
    if (this.attempt.currentPage >= totalPages) {
      this.attempt.currentPage = Math.max(0, totalPages - 1);
    }

    this.attemptBadgeEl.textContent = `${this.i18n.attemptLabel} #${this.attempt.attemptNumber}`;
    if (this.attempt.practiceMode !== 'full') {
      this.practiceBadgeEl.textContent = this.i18n.practiceModeBadge;
      this.practiceBadgeEl.classList.remove('hidden');
    } else {
      this.practiceBadgeEl.classList.add('hidden');
    }

    const perPref = this.effectivePerPage();
    this.perPageSelectEl.value = String(perPref);

    if (this.config.liveScore) {
      this.liveScoreEl.classList.remove('hidden');
      const gradedNow =
        this.attempt.status !== 'in_progress'
          ? gradeAttempt(
              active.map((q) => q.meta),
              this.attempt.answers,
              this.config.passingScore,
            )
          : gradeAttempt(
              active.filter((q) => this.attempt.checkedIds.includes(q.meta.id)).map((q) => q.meta),
              this.attempt.answers,
              this.config.passingScore,
            );
      const totalPossible = active.reduce((acc, q) => acc + q.meta.points, 0);
      this.liveScoreEl.textContent = `${this.i18n.score}: ${gradedNow.earned} / ${totalPossible} ${this.i18n.pts}`;
    } else {
      this.liveScoreEl.classList.add('hidden');
    }

    const completedCount = active.filter((q) =>
      this.attempt.status !== 'in_progress' || this.config.feedback === 'immediate'
        ? this.attempt.checkedIds.includes(q.meta.id) || this.attempt.status !== 'in_progress'
        : isQuestionAnswered(
            q.meta.type,
            this.attempt.answers[q.meta.id],
            q.meta.matchPairs?.length ?? 0,
          ),
    ).length;
    this.progressBarEl.max = Math.max(1, active.length);
    this.progressBarEl.value = completedCount;

    this.navPillsEl.replaceChildren();
    const per = this.effectivePerPage();
    const listForPages = this.filteredOrActiveQuestions();
    const visibleIds = new Set(this.visibleQuestionsOnCurrentPage().map((q) => q.meta.id));

    listForPages.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isVisible = visibleIds.has(q.meta.id);
      const isRevealed = this.isQuestionRevealed(q.meta.id);
      const isFlagged = this.attempt.flaggedIds.includes(q.meta.id);
      const answered = isQuestionAnswered(
        q.meta.type,
        this.attempt.answers[q.meta.id],
        q.meta.matchPairs?.length ?? 0,
      );

      let colorClass = 'btn-ghost border border-base-300';
      if (isRevealed) {
        const res = gradeQuestion(q.meta, this.attempt.answers[q.meta.id]);
        colorClass = res.isCorrect
          ? 'btn-success text-success-content'
          : res.isPartial
            ? 'btn-warning text-warning-content'
            : 'btn-error text-error-content';
      } else if (answered) {
        colorClass = 'btn-info text-info-content';
      }

      btn.className = [
        'btn btn-xs relative font-mono',
        colorClass,
        isVisible ? 'ring-2 ring-primary ring-offset-1 ring-offset-base-100' : '',
      ].join(' ');
      btn.textContent = String(idx + 1);
      if (isVisible) btn.setAttribute('aria-current', 'page');

      if (isFlagged) {
        const dot = document.createElement('span');
        dot.className = 'bg-warning absolute -top-1 -right-1 h-2 w-2 rounded-full';
        btn.appendChild(dot);
      }

      btn.addEventListener('click', () => {
        if (!this.config.allowSkip && this.attempt.status === 'in_progress') {
          const targetPage = per === 'all' ? 0 : Math.floor(idx / per);
          if (targetPage > this.attempt.currentPage && !this.canAdvanceFromCurrentPage()) {
            this.showNotice(this.i18n.skipBlockedNotice, 'warning');
            return;
          }
        }
        const prevPage = this.attempt.currentPage;
        const nextPage = per === 'all' ? 0 : Math.floor(idx / per);
        this.hideNotice();
        this.attempt.currentPage = nextPage;
        this.resetQuestionTimerIfActive();
        void this.persistInProgress();
        this.renderAll();
        if (nextPage !== prevPage) {
          this.scrollToQuizTop(true);
        }
      });

      this.navPillsEl.appendChild(btn);
    });

    const hasMorePages = this.attempt.currentPage < totalPages - 1;
    this.prevBtnEl.disabled = this.attempt.currentPage <= 0;
    this.nextBtnEl.disabled = !hasMorePages;
    this.nextBtnEl.classList.toggle('btn-primary', hasMorePages);
    this.nextBtnEl.classList.toggle('btn-outline', !hasMorePages);
    this.pageInfoEl.textContent = `${this.i18n.page} ${this.attempt.currentPage + 1} ${this.i18n.of} ${totalPages}`;

    const isInProgress = this.attempt.status === 'in_progress';
    this.submitBtnEl.classList.toggle('hidden', !isInProgress);
    this.submitBtnEl.classList.toggle('btn-primary', !hasMorePages);
    this.submitBtnEl.classList.toggle('btn-outline', hasMorePages);
    this.resetBtnEl.classList.toggle('hidden', !this.config.allowReset);
  }

  private setupDialogLightDismissFallback(): void {
    const dialog = this.dialogEl;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }

  private openConfirmDialog(opts: {
    title: string;
    body: string;
    confirmLabel: string;
    confirmVariant: 'primary' | 'error';
  }): Promise<boolean> {
    const dialog = this.dialogEl;
    if (!dialog || !this.dialogTitleEl || !this.dialogBodyEl || !this.dialogConfirmBtnEl) {
      return Promise.resolve(true);
    }

    this.dialogTitleEl.textContent = opts.title;
    this.dialogBodyEl.textContent = opts.body;
    this.dialogConfirmBtnEl.textContent = opts.confirmLabel;
    this.dialogConfirmBtnEl.className = `btn btn-sm ${
      opts.confirmVariant === 'error' ? 'btn-error' : 'btn-primary'
    }`;

    dialog.returnValue = '';
    return new Promise((resolve) => {
      const onClose = () => {
        const result = dialog.returnValue === 'confirm';
        dialog.returnValue = '';
        resolve(result);
      };
      dialog.addEventListener('close', onClose, { once: true });
      dialog.showModal();
    });
  }

  private setFocusMode(enable: boolean): void {
    if (!this.config.allowFocusMode && enable) return;
    setFocusModeElement(this.root, this.focusBtnEl, enable, {
      enter: this.i18n.focusMode || 'Focus mode',
      exit: this.i18n.exitFocus || 'Exit focus',
    });
  }

  private scrollToQuizTop(animate = false): void {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = reduceMotion ? 'auto' : 'smooth';

    if (this.root.dataset.embedFocused === 'true') {
      this.root.scrollTo({ top: 0, behavior });
    } else {
      this.root.scrollIntoView({ behavior, block: 'start' });
    }

    if (animate && !reduceMotion) {
      this.questionsHost.classList.remove('chirpy-quiz-questions-animate');
      void this.questionsHost.offsetWidth;
      this.questionsHost.classList.add('chirpy-quiz-questions-animate');
    }
  }

  private renderVisibleQuestions(): void {
    const isPaused = this.attempt.paused && this.attempt.status === 'in_progress';
    this.pausedOverlayEl.classList.toggle('hidden', !isPaused);
    this.questionsHost.classList.toggle('hidden', isPaused);
    this.footerEl.classList.toggle('hidden', isPaused);

    if (isPaused) return;

    const listForPages = this.filteredOrActiveQuestions();
    const visibleSet = new Set(this.visibleQuestionsOnCurrentPage().map((q) => q.meta.id));
    const totalCount = listForPages.length;

    for (const q of this.allQuestions) {
      if (!visibleSet.has(q.meta.id)) {
        q.el.classList.add('hidden');
        continue;
      }
      q.el.classList.remove('hidden');
      const displayIdx = listForPages.findIndex((item) => item.meta.id === q.meta.id);
      if (q.numBadgeEl) {
        q.numBadgeEl.textContent = `${this.i18n.question} ${displayIdx + 1} ${this.i18n.of} ${totalCount}`;
      }
      this.renderQuestionState(q);
    }
  }

  private renderQuestionState(q: ParsedQuestionDom): void {
    if (q.ptsBadgeEl) {
      q.ptsBadgeEl.textContent = `${q.meta.points} ${this.i18n.pts}`;
    }

    if (q.flagBtnEl) {
      q.flagBtnEl.classList.toggle('hidden', !this.config.allowFlagging);
      const isFlagged = this.attempt.flaggedIds.includes(q.meta.id);
      q.flagBtnEl.classList.toggle('btn-warning', isFlagged);
      q.flagBtnEl.classList.toggle('btn-ghost', !isFlagged);
      q.flagBtnEl.title = isFlagged ? this.i18n.unflag : this.i18n.flag;
      q.flagBtnEl.setAttribute('aria-pressed', String(isFlagged));
    }

    const revealed = this.isQuestionRevealed(q.meta.id);
    const locked = this.isQuestionLocked(q.meta.id);

    if (q.textInputEl) {
      q.textInputEl.disabled = locked;
    }

    if (q.checkBtnEl) {
      const showCheck =
        this.attempt.status === 'in_progress' &&
        this.config.feedback === 'immediate' &&
        !(this.config.lockChecked && this.attempt.checkedIds.includes(q.meta.id));
      q.checkBtnEl.classList.toggle('hidden', !showCheck);
    }

    let result: GradeResult | null = null;
    if (revealed) {
      result = gradeQuestion(q.meta, this.attempt.answers[q.meta.id]);
    }

    if (q.statusBadgeEl) {
      if (result) {
        q.statusBadgeEl.classList.remove('hidden', 'badge-success', 'badge-warning', 'badge-error');
        if (result.isCorrect) {
          q.statusBadgeEl.classList.add('badge-success');
          q.statusBadgeEl.textContent = `${this.i18n.correct} (+${result.earned})`;
        } else if (result.isPartial) {
          q.statusBadgeEl.classList.add('badge-warning');
          q.statusBadgeEl.textContent = `${this.i18n.partial} (+${result.earned})`;
        } else {
          q.statusBadgeEl.classList.add('badge-error');
          q.statusBadgeEl.textContent = `${this.i18n.incorrect} (0/${result.max})`;
        }
      } else {
        q.statusBadgeEl.classList.add('hidden');
      }
    }

    const showAnswers = this.shouldShowCorrectAnswers();

    if (q.meta.type === 'single' || q.meta.type === 'boolean' || q.meta.type === 'multiple') {
      for (const [optId, optEl] of q.optionEls.entries()) {
        optEl.classList.remove(
          'border-success',
          'bg-success/10',
          'border-error',
          'bg-error/10',
          'border-primary',
          'bg-primary/5',
        );
        const selected = this.isOptionSelected(q.meta.id, optId);
        const isCorrectOpt = q.meta.correctIds?.includes(optId) ?? false;

        if (revealed && showAnswers) {
          if (isCorrectOpt) {
            optEl.classList.add('border-success', 'bg-success/10');
          } else if (selected) {
            optEl.classList.add('border-error', 'bg-error/10');
          }
        } else if (selected) {
          optEl.classList.add('border-primary', 'bg-primary/5');
        }
      }
    }

    if (result && (q.meta.type === 'text' || q.meta.type === 'order' || q.meta.type === 'match')) {
      q.feedbackBannerEl.className = `chirpy-quiz-q-feedback mt-3 rounded-lg border px-3 py-2 text-xs ${
        result.isCorrect
          ? 'border-success/40 bg-success/10 text-base-content'
          : result.isPartial
            ? 'border-warning/40 bg-warning/10 text-base-content'
            : 'border-error/40 bg-error/10 text-base-content'
      }`;

      let extra = '';
      if (!result.isCorrect && showAnswers) {
        if (q.meta.type === 'text' && q.meta.textConfig?.accepted.length) {
          extra = ` · ${this.i18n.acceptedAnswers}: ${q.meta.textConfig.accepted.join(' / ')}`;
        } else if (q.meta.type === 'match' && q.meta.matchPairs?.length) {
          const rightOrder =
            this.attempt.optionOrders[q.meta.id] ?? Array.from(q.matchRightEls.keys());
          const leftEntries = Array.from(q.matchLeftEls.entries());
          const pairText = q.meta.matchPairs
            .map((p) => {
              const lIdx = leftEntries.findIndex(([pid]) => pid === p.id);
              const rIdx = rightOrder.indexOf(p.rightId);
              return `#${lIdx + 1} → ${String.fromCharCode(65 + Math.max(0, rIdx))}`;
            })
            .join(', ');
          extra = ` · ${this.i18n.correctPairs}: ${pairText}`;
        } else if (q.meta.type === 'order' && q.meta.correctOrder?.length) {
          const orderText = q.meta.correctOrder
            .map((optId) => {
              const text = q.optionEls
                .get(optId)
                ?.querySelector('.chirpy-quiz-option-content')
                ?.textContent?.trim();
              return text || optId;
            })
            .join(' → ');
          extra = ` · ${this.i18n.correctOrder}: ${orderText}`;
        }
      }

      q.feedbackBannerEl.textContent = `${
        result.isCorrect
          ? this.i18n.correct
          : result.isPartial
            ? this.i18n.partial
            : this.i18n.incorrect
      } — ${result.earned} / ${result.max} ${this.i18n.pts}${extra}`;
      q.feedbackBannerEl.classList.remove('hidden');
    } else {
      q.feedbackBannerEl.classList.add('hidden');
    }

    if (q.explanationEl) {
      const canShowExp = this.shouldShowExplanation(q.meta.id);
      q.explanationEl.classList.toggle('hidden', !canShowExp);
    }
  }

  private shouldShowCorrectAnswers(): boolean {
    if (this.config.showExplanations === 'after-pass') {
      return this.attempt.status !== 'in_progress' && this.attempt.passed;
    }
    if (this.config.showExplanations === 'after-submit') {
      return this.attempt.status !== 'in_progress';
    }
    return true;
  }

  private shouldShowExplanation(qId: string): boolean {
    if (this.config.showExplanations === 'after-pass') {
      return this.attempt.status !== 'in_progress' && this.attempt.passed;
    }
    if (this.config.showExplanations === 'after-submit') {
      return this.attempt.status !== 'in_progress';
    }
    return this.isQuestionRevealed(qId);
  }

  private renderSummary(): void {
    if (this.attempt.status === 'in_progress') {
      this.summaryEl.classList.add('hidden');
      this.summaryEl.replaceChildren();
      return;
    }

    this.summaryEl.classList.remove('hidden');
    const a = this.attempt;
    const active = this.activeQuestions();
    const missedCount = a.missedIds.length;
    const flaggedCount = a.flaggedIds.length;
    const elapsedSec = Math.round(a.elapsedActiveMs / 1000);
    const exhausted = this.retriesExhausted();

    const passBadge =
      this.config.passingScore > 0
        ? a.passed
          ? `<span class="badge badge-success">${this.i18n.passed}</span>`
          : `<span class="badge badge-warning">${this.i18n.needsReview}</span>`
        : '';

    this.summaryEl.innerHTML = `
      <div class="border-base-300 bg-base-200/50 rounded-xl border p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h3 class="text-lg font-bold m-0">${this.i18n.summaryTitle}</h3>
            ${passBadge}
          </div>
          <span class="text-base-content/70 font-mono text-xs">${formatSeconds(elapsedSec)}</span>
        </div>

        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div class="bg-base-100 border-base-300 rounded-lg border p-3">
            <div class="text-base-content/60 text-xs">${this.i18n.score}</div>
            <div class="text-xl font-bold">${a.score} / ${a.maxScore} <span class="text-sm font-normal">(${a.percentage}%)</span></div>
          </div>
          <div class="bg-base-100 border-base-300 rounded-lg border p-3">
            <div class="text-base-content/60 text-xs">${this.i18n.correct}</div>
            <div class="text-xl font-bold">${active.length - missedCount} / ${active.length}</div>
          </div>
          <div class="bg-base-100 border-base-300 col-span-2 rounded-lg border p-3 sm:col-span-1">
            <div class="text-base-content/60 text-xs">${this.i18n.attemptsUsed}</div>
            <div class="text-xl font-bold">${this.summary?.attemptsUsed ?? a.attemptNumber}${
              Number.isFinite(this.config.maxRetries) ? ` / ${this.config.maxRetries}` : ''
            }</div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="join">
            <button type="button" class="btn btn-xs join-item ${
              this.reviewFilter === 'all' ? 'btn-primary' : 'btn-outline'
            }" data-filter="all">${this.i18n.filterAll} (${active.length})</button>
            <button type="button" class="btn btn-xs join-item ${
              this.reviewFilter === 'incorrect' ? 'btn-primary' : 'btn-outline'
            }" data-filter="incorrect">${this.i18n.filterIncorrect} (${missedCount})</button>
            ${
              this.config.allowFlagging
                ? `<button type="button" class="btn btn-xs join-item ${
                    this.reviewFilter === 'flagged' ? 'btn-primary' : 'btn-outline'
                  }" data-filter="flagged">${this.i18n.filterFlagged} (${flaggedCount})</button>`
                : ''
            }
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${
              missedCount > 0
                ? `<button type="button" class="btn btn-sm btn-warning btn-outline" data-retake="missed">${this.i18n.practiceMissed} (${missedCount})</button>`
                : ''
            }
            ${
              flaggedCount > 0 && this.config.allowFlagging
                ? `<button type="button" class="btn btn-sm btn-outline" data-retake="flagged">${this.i18n.practiceFlagged} (${flaggedCount})</button>`
                : ''
            }
            ${
              exhausted
                ? `<span class="text-error text-xs font-medium">${this.i18n.retriesExhausted}</span>`
                : `<button type="button" class="btn btn-sm btn-primary" data-retake="full">${this.i18n.retakeFull}</button>`
            }
          </div>
        </div>
      </div>
    `;

    this.summaryEl.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.filter as 'all' | 'incorrect' | 'flagged';
        this.reviewFilter = next;
        this.attempt.currentPage = 0;
        this.renderAll();
      });
    });

    this.summaryEl.querySelectorAll<HTMLButtonElement>('[data-retake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.retake as AttemptPracticeMode;
        void this.handleRetake(mode);
      });
    });
  }
}

export function initQuizRunners(scope: ParentNode = document): void {
  const roots = scope.querySelectorAll<HTMLElement>('[data-quiz-root]');
  roots.forEach((root) => {
    if (root.dataset.quizInitialized === 'true') return;
    const cfg = decodeQuizPayload<QuizConfig>(root.dataset.quizConfig ?? '');
    const i18nRaw = root.dataset.quizI18n;
    if (!cfg || !i18nRaw) return;

    try {
      cfg.maxRetries = typeof cfg.maxRetries === 'number' ? cfg.maxRetries : Infinity;
      const i18n = JSON.parse(i18nRaw) as QuizI18nStrings;
      root.dataset.quizInitialized = 'true';
      new QuizInstance(root, cfg, i18n);
    } catch (err) {
      console.error('Failed to initialize quiz:', err);
    }
  });
}
