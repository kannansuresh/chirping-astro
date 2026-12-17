/* global document, window, navigator, localStorage, Blob, URL, Event, CustomEvent, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, HTMLButtonElement */
/**
 * Client controller for the unlisted `/quiz-designer` page.
 * Provides visual authoring, snippet helpers, local draft persistence,
 * round-trip MDX import/export, and an interactive live preview powered
 * by the exact same `QuizRunner` used on published posts.
 */

import {
  encodeQuizPayload,
  type FeedbackMode,
  type MultipleScoringMode,
  type PerPageOption,
  type QuestionType,
  type QuizConfig,
  type ShowExplanationsMode,
  type TextMatchMode,
  type TimeoutAction,
  type TimerMode,
} from './quiz-engine';
import {
  createDefaultQuizModel,
  parseQuizFromMdx,
  serializeQuizPostToMdx,
  serializeQuizToMdx,
  type DesignerQuestion,
  type DesignerQuizModel,
  type PostExportMeta,
} from './quiz-mdx';
import { renderQuizPreviewMarkdown } from './quiz-preview-markdown';
import { initQuizRunners, type QuizI18nStrings } from './quiz-runner';

const DRAFT_STORAGE_KEY = 'chirpy-quiz-designer-draft-v1';

interface DesignerUiLabels {
  copied: string;
  copySnippet: string;
  copyPost: string;
  duplicateQuestion: string;
  deleteQuestion: string;
  importError: string;
  importSuccess: string;
  explanationLabel: string;
  flagLabel: string;
  checkLabel: string;
  prevLabel: string;
  nextLabel: string;
  resetLabel: string;
  submitLabel: string;
  pauseLabel: string;
  resumeLabel: string;
  pausedTitle: string;
  pausedBody: string;
  perPageLabel: string;
  navigatorLabel: string;
}

const SNIPPETS: Record<string, string> = {
  code: '\n```ts\nconst count = signal(1);\nconst doubled = computed(() => count() * 2);\n```\n',
  mermaid:
    '\n```mermaid\nflowchart LR\n  A[Start] --> B{Ready?}\n  B -->|Yes| C[Run]\n  B -->|No| D[Wait]\n```\n',
  math: ' $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$ ',
  image: '\n![Diagram alt text](/images/example.png)\n',
  alert: '\n```alert\ntype: info\ntitle: Hint\nRemember to check edge cases.\n```\n',
};

function createSampleQuizModel(): DesignerQuizModel {
  const base = createDefaultQuizModel();
  base.id = 'sample-architecture-quiz';
  base.title = 'Full-Stack Architecture Practice Quiz';
  base.feedback = 'immediate';
  base.questionsPerPage = 2;
  base.perPageOptions = [1, 2, 5, 'all'];
  base.timeLimit = 300;
  base.timerMode = 'pauseable';
  base.passingScore = 60;
  base.shuffleOptions = true;
  base.multipleScoring = 'partial';
  base.questions = [
    {
      id: 'q1',
      type: 'single',
      points: 10,
      prompt:
        'What does `computed()` do in the following snippet?\n\n```ts\nconst price = signal(20);\nconst tax = computed(() => price() * 0.1);\n```',
      options: [
        { id: 'a', body: 'Lazily derives and memoizes `price() * 0.1`', correct: true, order: 1 },
        { id: 'b', body: 'Schedules a recurring interval every 100ms', correct: false, order: 2 },
        {
          id: 'c',
          body: 'Mutates `price` directly:\n```ts\nprice.set(2);\n```',
          correct: false,
          order: 3,
        },
      ],
      matchPairs: [],
      accepted: [],
      textMatch: 'exact',
      caseSensitive: false,
      tolerance: 0,
      placeholder: '',
      explanation: '`computed()` creates a **lazy, memoized** reactive derivation.',
    },
    {
      id: 'q2',
      type: 'multiple',
      points: 10,
      multipleScoring: 'partial',
      prompt: 'Select all true statements about Big-O complexity ($O(n \\log n)$ vs $O(n^2)$):',
      options: [
        {
          id: 'a',
          body: 'Merge sort runs in $O(n \\log n)$ worst-case time',
          correct: true,
          order: 1,
        },
        { id: 'b', body: 'Hash table average lookup is $O(1)$', correct: true, order: 2 },
        { id: 'c', body: 'Bubble sort is always $O(\\log n)$', correct: false, order: 3 },
      ],
      matchPairs: [],
      accepted: [],
      textMatch: 'exact',
      caseSensitive: false,
      tolerance: 0,
      placeholder: '',
      explanation: 'Merge sort is $O(n \\log n)$ and hash tables average $O(1)$ lookup.',
    },
    {
      id: 'q3',
      type: 'match',
      points: 15,
      prompt: 'Match each architecture flow diagram with its pattern name:',
      options: [],
      matchPairs: [
        {
          id: 'p1',
          left: '```mermaid\nflowchart LR\n  Client --> CDN --> StaticHTML\n```',
          right: 'Static Edge Delivery (SSG)',
        },
        {
          id: 'p2',
          left: '```mermaid\nflowchart LR\n  Client --> API --> DB[(IndexedDB)]\n```',
          right: 'Local-First Persistence',
        },
      ],
      accepted: [],
      textMatch: 'exact',
      caseSensitive: false,
      tolerance: 0,
      placeholder: '',
      explanation:
        'Astro ships static HTML to CDNs while browser apps can persist state locally in IndexedDB.',
    },
    {
      id: 'q4',
      type: 'text',
      points: 10,
      prompt: 'Which browser storage API persists structured quiz attempts locally across reloads?',
      options: [],
      matchPairs: [],
      accepted: ['IndexedDB', 'indexeddb'],
      textMatch: 'exact',
      caseSensitive: false,
      tolerance: 0,
      placeholder: 'e.g. IndexedDB',
      explanation: 'IndexedDB stores structured objects and indexes asynchronously.',
    },
  ];
  return base;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function insertAtCursor(textarea: HTMLTextAreaElement, snippet: string): void {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  textarea.value = textarea.value.slice(0, start) + snippet + textarea.value.slice(end);
  const nextPos = start + snippet.length;
  textarea.setSelectionRange(nextPos, nextPos);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  textarea.focus();
}

export function initQuizDesigner(root: HTMLElement): void {
  if (root.dataset.designerInit === 'true') return;
  root.dataset.designerInit = 'true';

  const quizI18n = JSON.parse(root.dataset.quizI18n ?? '{}') as QuizI18nStrings;
  const labels = JSON.parse(root.dataset.designerLabels ?? '{}') as DesignerUiLabels;

  let model: DesignerQuizModel = loadDraft() ?? createSampleQuizModel();
  let activeQIdx = 0;
  let postMeta: PostExportMeta = {
    title: model.title || 'Practice Quiz',
    description: 'Interactive knowledge check built with Chirping Astro.',
    pubDate: new Date().toISOString().slice(0, 10),
    tags: ['quiz'],
    categories: ['Tutorials'],
    translationKey: model.translationKey || 'practice-quiz',
  };

  // Tab controls
  const tabBtns = root.querySelectorAll<HTMLButtonElement>('[data-designer-tab]');
  const tabPanels = root.querySelectorAll<HTMLElement>('[data-designer-panel]');

  function switchTab(tabName: string): void {
    tabBtns.forEach((btn) => {
      const active = btn.dataset.designerTab === tabName;
      btn.classList.toggle('tab-active', active);
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.designerPanel !== tabName);
    });
    if (tabName === 'preview') renderPreview();
    if (tabName === 'export') refreshExportOutputs();
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.designerTab) switchTab(btn.dataset.designerTab);
    });
  });

  // Top toolbar buttons
  root.querySelector('[data-action="load-sample"]')?.addEventListener('click', () => {
    model = createSampleQuizModel();
    activeQIdx = 0;
    saveDraft();
    syncAllForms();
  });

  root.querySelector('[data-action="reset-blank"]')?.addEventListener('click', () => {
    model = createDefaultQuizModel();
    activeQIdx = 0;
    saveDraft();
    syncAllForms();
  });

  function saveDraft(): void {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(model));
    } catch {
      /* ignore storage quota errors */
    }
  }

  function loadDraft(): DesignerQuizModel | null {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DesignerQuizModel;
      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  // -------------------------------------------------------------------------
  // Questions Tab: Sidebar + Editor
  // -------------------------------------------------------------------------
  const qListEl = root.querySelector('[data-q-list]') as HTMLElement;
  const qEditorEl = root.querySelector('[data-q-editor]') as HTMLElement;

  root.querySelector('[data-action="add-question"]')?.addEventListener('click', () => {
    const nextNum = model.questions.length + 1;
    const newQ: DesignerQuestion = {
      id: `q${nextNum}`,
      type: 'single',
      prompt: `Question ${nextNum} prompt...`,
      options: [
        { id: 'a', body: 'Option A', correct: true, order: 1 },
        { id: 'b', body: 'Option B', correct: false, order: 2 },
      ],
      matchPairs: [
        { id: 'p1', left: 'Item 1', right: 'Match 1' },
        { id: 'p2', left: 'Item 2', right: 'Match 2' },
      ],
      accepted: ['answer'],
      textMatch: 'exact',
      caseSensitive: false,
      tolerance: 0,
      placeholder: '',
      explanation: '',
    };
    model.questions.push(newQ);
    activeQIdx = model.questions.length - 1;
    saveDraft();
    renderQuestionList();
    renderQuestionEditor();
  });

  function renderQuestionList(): void {
    qListEl.replaceChildren();
    model.questions.forEach((q, idx) => {
      const row = document.createElement('div');
      row.className = `flex items-center justify-between gap-1 rounded-lg border p-2 cursor-pointer transition ${
        idx === activeQIdx
          ? 'border-primary bg-primary/10'
          : 'border-base-300 bg-base-100 hover:border-primary/50'
      }`;

      const info = document.createElement('button');
      info.type = 'button';
      info.className = 'flex-1 text-left min-w-0';
      info.innerHTML = `
        <div class="flex items-center gap-1.5">
          <span class="badge badge-xs badge-neutral font-mono">#${idx + 1}</span>
          <span class="badge badge-xs badge-outline">${escapeHtml(q.type)}</span>
          <span class="text-xs font-mono text-base-content/60">${q.points ?? model.defaultPoints} pts</span>
        </div>
        <div class="truncate text-xs mt-1 text-base-content/80">${escapeHtml(q.prompt.split('\n')[0] || q.id)}</div>
      `;
      info.addEventListener('click', () => {
        activeQIdx = idx;
        renderQuestionList();
        renderQuestionEditor();
      });

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-0.5 shrink-0';

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'btn btn-ghost btn-xs px-1';
      up.textContent = '↑';
      up.disabled = idx === 0;
      up.addEventListener('click', (e) => {
        e.stopPropagation();
        [model.questions[idx - 1], model.questions[idx]] = [
          model.questions[idx],
          model.questions[idx - 1],
        ];
        activeQIdx = idx - 1;
        saveDraft();
        renderQuestionList();
        renderQuestionEditor();
      });

      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'btn btn-ghost btn-xs px-1';
      down.textContent = '↓';
      down.disabled = idx === model.questions.length - 1;
      down.addEventListener('click', (e) => {
        e.stopPropagation();
        [model.questions[idx + 1], model.questions[idx]] = [
          model.questions[idx],
          model.questions[idx + 1],
        ];
        activeQIdx = idx + 1;
        saveDraft();
        renderQuestionList();
        renderQuestionEditor();
      });

      const dup = document.createElement('button');
      dup.type = 'button';
      dup.className = 'btn btn-ghost btn-xs px-1';
      dup.textContent = '⧉';
      dup.title = labels.duplicateQuestion ?? 'Duplicate';
      dup.addEventListener('click', (e) => {
        e.stopPropagation();
        const clone = JSON.parse(JSON.stringify(q)) as DesignerQuestion;
        clone.id = `${q.id}-copy-${model.questions.length + 1}`;
        model.questions.splice(idx + 1, 0, clone);
        activeQIdx = idx + 1;
        saveDraft();
        renderQuestionList();
        renderQuestionEditor();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-ghost btn-xs px-1 text-error';
      del.textContent = '✕';
      del.disabled = model.questions.length <= 1;
      del.title = labels.deleteQuestion ?? 'Delete';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        if (model.questions.length <= 1) return;
        model.questions.splice(idx, 1);
        activeQIdx = Math.min(activeQIdx, model.questions.length - 1);
        saveDraft();
        renderQuestionList();
        renderQuestionEditor();
      });

      actions.append(up, down, dup, del);
      row.append(info, actions);
      qListEl.appendChild(row);
    });
  }

  function makeSnippetToolbar(targetTextarea: HTMLTextAreaElement): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'flex flex-wrap gap-1 mb-1';
    const items: Array<[string, string]> = [
      ['+ Code', SNIPPETS.code],
      ['+ Mermaid', SNIPPETS.mermaid],
      ['+ Math', SNIPPETS.math],
      ['+ Image', SNIPPETS.image],
      ['+ Alert', SNIPPETS.alert],
    ];
    for (const [label, snippet] of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-xs btn-ghost border border-base-300 font-mono';
      btn.textContent = label;
      btn.addEventListener('click', () => insertAtCursor(targetTextarea, snippet));
      bar.appendChild(btn);
    }
    return bar;
  }

  function renderQuestionEditor(): void {
    const q = model.questions[activeQIdx];
    if (!q) return;

    qEditorEl.replaceChildren();

    // Top row: ID, Type, Points
    const metaRow = document.createElement('div');
    metaRow.className = 'grid grid-cols-1 gap-3 sm:grid-cols-3 mb-4';
    metaRow.innerHTML = `
      <label class="form-control">
        <span class="label-text text-xs font-semibold mb-1">Question ID</span>
        <input type="text" class="input input-bordered input-sm font-mono" data-f-id value="${escapeHtml(q.id)}" />
      </label>
      <label class="form-control">
        <span class="label-text text-xs font-semibold mb-1">Type</span>
        <select class="select select-bordered select-sm" data-f-type>
          <option value="single" ${q.type === 'single' ? 'selected' : ''}>Single choice</option>
          <option value="multiple" ${q.type === 'multiple' ? 'selected' : ''}>Multiple choice</option>
          <option value="boolean" ${q.type === 'boolean' ? 'selected' : ''}>True / False</option>
          <option value="text" ${q.type === 'text' ? 'selected' : ''}>Short answer / Numeric / Regex</option>
          <option value="order" ${q.type === 'order' ? 'selected' : ''}>Ordering</option>
          <option value="match" ${q.type === 'match' ? 'selected' : ''}>Matching pairs</option>
        </select>
      </label>
      <label class="form-control">
        <span class="label-text text-xs font-semibold mb-1">Points (blank = default ${model.defaultPoints})</span>
        <input type="number" min="0" class="input input-bordered input-sm" data-f-points value="${q.points ?? ''}" placeholder="${model.defaultPoints}" />
      </label>
    `;

    metaRow.querySelector<HTMLInputElement>('[data-f-id]')?.addEventListener('input', (e) => {
      q.id = (e.target as HTMLInputElement).value.trim() || `q${activeQIdx + 1}`;
      saveDraft();
      renderQuestionList();
    });

    metaRow.querySelector<HTMLSelectElement>('[data-f-type]')?.addEventListener('change', (e) => {
      const nextType = (e.target as HTMLSelectElement).value as QuestionType;
      q.type = nextType;
      if (nextType === 'boolean' && q.options.length !== 2) {
        q.options = [
          { id: 'true', body: 'True', correct: true, order: 1 },
          { id: 'false', body: 'False', correct: false, order: 2 },
        ];
      } else if (
        (nextType === 'single' || nextType === 'multiple' || nextType === 'order') &&
        q.options.length === 0
      ) {
        q.options = [
          { id: 'a', body: 'Option A', correct: true, order: 1 },
          { id: 'b', body: 'Option B', correct: false, order: 2 },
        ];
      } else if (nextType === 'match' && q.matchPairs.length === 0) {
        q.matchPairs = [
          { id: 'p1', left: 'Left 1', right: 'Right 1' },
          { id: 'p2', left: 'Left 2', right: 'Right 2' },
        ];
      }
      saveDraft();
      renderQuestionList();
      renderQuestionEditor();
    });

    metaRow.querySelector<HTMLInputElement>('[data-f-points]')?.addEventListener('input', (e) => {
      const raw = (e.target as HTMLInputElement).value.trim();
      q.points = raw === '' ? undefined : Math.max(0, Number(raw) || 0);
      saveDraft();
      renderQuestionList();
    });

    qEditorEl.appendChild(metaRow);

    // Prompt editor
    const promptWrap = document.createElement('div');
    promptWrap.className = 'mb-4';
    const promptLabel = document.createElement('div');
    promptLabel.className = 'text-xs font-semibold mb-1';
    promptLabel.textContent = 'Prompt (Markdown + Code + Mermaid + KaTeX + Images)';
    const promptTextarea = document.createElement('textarea');
    promptTextarea.className =
      'textarea textarea-bordered w-full font-mono text-xs leading-relaxed';
    promptTextarea.rows = 5;
    promptTextarea.value = q.prompt;
    promptTextarea.addEventListener('input', () => {
      q.prompt = promptTextarea.value;
      saveDraft();
      renderQuestionList();
    });
    promptWrap.append(promptLabel, makeSnippetToolbar(promptTextarea), promptTextarea);
    qEditorEl.appendChild(promptWrap);

    // Type-specific answer builder
    const ansSection = document.createElement('div');
    ansSection.className = 'mb-4 space-y-3';

    if (
      q.type === 'single' ||
      q.type === 'multiple' ||
      q.type === 'boolean' ||
      q.type === 'order'
    ) {
      const header = document.createElement('div');
      header.className = 'flex items-center justify-between gap-2';
      header.innerHTML = `<span class="text-xs font-semibold">${
        q.type === 'order' ? 'Items in Correct Order' : 'Options (Rich Markdown supported)'
      }</span>`;
      if (q.type !== 'boolean') {
        const addOptBtn = document.createElement('button');
        addOptBtn.type = 'button';
        addOptBtn.className = 'btn btn-xs btn-outline btn-primary';
        addOptBtn.textContent = '+ Add option';
        addOptBtn.addEventListener('click', () => {
          const nextIdx = q.options.length;
          const nextId = String.fromCharCode(97 + nextIdx);
          q.options.push({
            id: nextId,
            body: `Option ${nextId.toUpperCase()}`,
            correct: false,
            order: nextIdx + 1,
          });
          saveDraft();
          renderQuestionEditor();
        });
        header.appendChild(addOptBtn);
      }
      ansSection.appendChild(header);

      q.options.forEach((opt, oIdx) => {
        const card = document.createElement('div');
        card.className = 'border-base-300 bg-base-200/40 rounded-lg border p-3 space-y-2';

        const top = document.createElement('div');
        top.className = 'flex flex-wrap items-center justify-between gap-2';

        const leftControls = document.createElement('div');
        leftControls.className = 'flex items-center gap-2';

        const idInput = document.createElement('input');
        idInput.type = 'text';
        idInput.className = 'input input-bordered input-xs w-20 font-mono';
        idInput.value = opt.id;
        idInput.addEventListener('input', () => {
          opt.id = idInput.value.trim() || `opt-${oIdx + 1}`;
          saveDraft();
        });
        leftControls.appendChild(idInput);

        if (q.type === 'order') {
          const ordBadge = document.createElement('span');
          ordBadge.className = 'badge badge-xs badge-neutral font-mono';
          ordBadge.textContent = `Order #${oIdx + 1}`;
          opt.order = oIdx + 1;
          leftControls.appendChild(ordBadge);
        } else {
          const corrLabel = document.createElement('label');
          corrLabel.className = 'flex items-center gap-1.5 text-xs cursor-pointer';
          const corrInput = document.createElement('input');
          corrInput.type = q.type === 'multiple' ? 'checkbox' : 'radio';
          corrInput.name = `designer-corr-${q.id}`;
          corrInput.className =
            q.type === 'multiple'
              ? 'checkbox checkbox-success checkbox-xs'
              : 'radio radio-success radio-xs';
          corrInput.checked = opt.correct;
          corrInput.addEventListener('change', () => {
            if (q.type !== 'multiple') {
              q.options.forEach((item) => {
                item.correct = false;
              });
            }
            opt.correct = corrInput.checked;
            saveDraft();
          });
          const corrSpan = document.createElement('span');
          corrSpan.textContent = 'Correct';
          corrLabel.append(corrInput, corrSpan);
          leftControls.appendChild(corrLabel);
        }

        const rightBtns = document.createElement('div');
        rightBtns.className = 'flex items-center gap-1';
        if (q.type === 'order') {
          const up = document.createElement('button');
          up.type = 'button';
          up.className = 'btn btn-ghost btn-xs';
          up.textContent = '↑';
          up.disabled = oIdx === 0;
          up.addEventListener('click', () => {
            [q.options[oIdx - 1], q.options[oIdx]] = [q.options[oIdx], q.options[oIdx - 1]];
            q.options.forEach((o, i) => (o.order = i + 1));
            saveDraft();
            renderQuestionEditor();
          });
          const down = document.createElement('button');
          down.type = 'button';
          down.className = 'btn btn-ghost btn-xs';
          down.textContent = '↓';
          down.disabled = oIdx === q.options.length - 1;
          down.addEventListener('click', () => {
            [q.options[oIdx + 1], q.options[oIdx]] = [q.options[oIdx], q.options[oIdx + 1]];
            q.options.forEach((o, i) => (o.order = i + 1));
            saveDraft();
            renderQuestionEditor();
          });
          rightBtns.append(up, down);
        }

        if (q.type !== 'boolean' && q.options.length > 2) {
          const rem = document.createElement('button');
          rem.type = 'button';
          rem.className = 'btn btn-ghost btn-xs text-error';
          rem.textContent = '✕';
          rem.addEventListener('click', () => {
            q.options.splice(oIdx, 1);
            saveDraft();
            renderQuestionEditor();
          });
          rightBtns.appendChild(rem);
        }

        top.append(leftControls, rightBtns);

        const optTextarea = document.createElement('textarea');
        optTextarea.className = 'textarea textarea-bordered w-full font-mono text-xs';
        optTextarea.rows = 2;
        optTextarea.value = opt.body;
        optTextarea.addEventListener('input', () => {
          opt.body = optTextarea.value;
          saveDraft();
        });

        card.append(top, makeSnippetToolbar(optTextarea), optTextarea);
        ansSection.appendChild(card);
      });
    } else if (q.type === 'text') {
      const box = document.createElement('div');
      box.className = 'border-base-300 bg-base-200/40 rounded-lg border p-3 space-y-3';
      box.innerHTML = `
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label class="form-control">
            <span class="label-text text-xs font-semibold mb-1">Match Mode</span>
            <select class="select select-bordered select-sm" data-t-match>
              <option value="exact" ${q.textMatch === 'exact' ? 'selected' : ''}>Exact text</option>
              <option value="regex" ${q.textMatch === 'regex' ? 'selected' : ''}>Regex</option>
              <option value="numeric" ${q.textMatch === 'numeric' ? 'selected' : ''}>Numeric (± tolerance)</option>
            </select>
          </label>
          <label class="form-control">
            <span class="label-text text-xs font-semibold mb-1">Numeric Tolerance</span>
            <input type="number" step="any" min="0" class="input input-bordered input-sm" data-t-tol value="${q.tolerance}" />
          </label>
          <label class="flex items-center gap-2 pt-5 cursor-pointer text-xs">
            <input type="checkbox" class="checkbox checkbox-sm" data-t-case ${q.caseSensitive ? 'checked' : ''} />
            <span>Case sensitive</span>
          </label>
        </div>
        <label class="form-control">
          <span class="label-text text-xs font-semibold mb-1">Accepted answers (one per line)</span>
          <textarea class="textarea textarea-bordered font-mono text-xs" rows="3" data-t-acc>${escapeHtml(q.accepted.join('\n'))}</textarea>
        </label>
        <label class="form-control">
          <span class="label-text text-xs font-semibold mb-1">Input placeholder</span>
          <input type="text" class="input input-bordered input-sm" data-t-ph value="${escapeHtml(q.placeholder)}" />
        </label>
      `;

      box.querySelector<HTMLSelectElement>('[data-t-match]')?.addEventListener('change', (e) => {
        q.textMatch = (e.target as HTMLSelectElement).value as TextMatchMode;
        saveDraft();
      });
      box.querySelector<HTMLInputElement>('[data-t-tol]')?.addEventListener('input', (e) => {
        q.tolerance = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
        saveDraft();
      });
      box.querySelector<HTMLInputElement>('[data-t-case]')?.addEventListener('change', (e) => {
        q.caseSensitive = (e.target as HTMLInputElement).checked;
        saveDraft();
      });
      box.querySelector<HTMLTextAreaElement>('[data-t-acc]')?.addEventListener('input', (e) => {
        q.accepted = (e.target as HTMLTextAreaElement).value
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        saveDraft();
      });
      box.querySelector<HTMLInputElement>('[data-t-ph]')?.addEventListener('input', (e) => {
        q.placeholder = (e.target as HTMLInputElement).value;
        saveDraft();
      });

      ansSection.appendChild(box);
    } else if (q.type === 'match') {
      const header = document.createElement('div');
      header.className = 'flex items-center justify-between gap-2';
      header.innerHTML = `<span class="text-xs font-semibold">Match Pairs (Rich Markdown supported on both sides)</span>`;
      const addPairBtn = document.createElement('button');
      addPairBtn.type = 'button';
      addPairBtn.className = 'btn btn-xs btn-outline btn-primary';
      addPairBtn.textContent = '+ Add pair';
      addPairBtn.addEventListener('click', () => {
        const n = q.matchPairs.length + 1;
        q.matchPairs.push({ id: `p${n}`, left: `Left ${n}`, right: `Right ${n}` });
        saveDraft();
        renderQuestionEditor();
      });
      header.appendChild(addPairBtn);
      ansSection.appendChild(header);

      q.matchPairs.forEach((pair, pIdx) => {
        const card = document.createElement('div');
        card.className = 'border-base-300 bg-base-200/40 rounded-lg border p-3 space-y-2';
        const top = document.createElement('div');
        top.className = 'flex items-center justify-between';
        top.innerHTML = `<span class="badge badge-xs badge-neutral font-mono">${escapeHtml(pair.id)}</span>`;
        if (q.matchPairs.length > 2) {
          const rem = document.createElement('button');
          rem.type = 'button';
          rem.className = 'btn btn-ghost btn-xs text-error';
          rem.textContent = '✕';
          rem.addEventListener('click', () => {
            q.matchPairs.splice(pIdx, 1);
            saveDraft();
            renderQuestionEditor();
          });
          top.appendChild(rem);
        }

        const cols = document.createElement('div');
        cols.className = 'grid grid-cols-1 gap-3 md:grid-cols-2';

        const leftWrap = document.createElement('div');
        const leftTa = document.createElement('textarea');
        leftTa.className = 'textarea textarea-bordered w-full font-mono text-xs';
        leftTa.rows = 3;
        leftTa.value = pair.left;
        leftTa.addEventListener('input', () => {
          pair.left = leftTa.value;
          saveDraft();
        });
        leftWrap.append(makeSnippetToolbar(leftTa), leftTa);

        const rightWrap = document.createElement('div');
        const rightTa = document.createElement('textarea');
        rightTa.className = 'textarea textarea-bordered w-full font-mono text-xs';
        rightTa.rows = 3;
        rightTa.value = pair.right;
        rightTa.addEventListener('input', () => {
          pair.right = rightTa.value;
          saveDraft();
        });
        rightWrap.append(makeSnippetToolbar(rightTa), rightTa);

        cols.append(leftWrap, rightWrap);
        card.append(top, cols);
        ansSection.appendChild(card);
      });
    }

    qEditorEl.appendChild(ansSection);

    // Explanation editor
    const expWrap = document.createElement('div');
    const expLabel = document.createElement('div');
    expLabel.className = 'text-xs font-semibold mb-1';
    expLabel.textContent = 'Explanation (revealed after checking/submitting)';
    const expTextarea = document.createElement('textarea');
    expTextarea.className = 'textarea textarea-bordered w-full font-mono text-xs';
    expTextarea.rows = 3;
    expTextarea.value = q.explanation;
    expTextarea.addEventListener('input', () => {
      q.explanation = expTextarea.value;
      saveDraft();
    });
    expWrap.append(expLabel, makeSnippetToolbar(expTextarea), expTextarea);
    qEditorEl.appendChild(expWrap);
  }

  // -------------------------------------------------------------------------
  // Settings Tab
  // -------------------------------------------------------------------------
  function bindSettingsForm(): void {
    const s = root.querySelector('[data-designer-panel="settings"]') as HTMLElement;
    const setVal = (sel: string, v: string) => {
      const el = s.querySelector<HTMLInputElement | HTMLSelectElement>(sel);
      if (el) el.value = v;
    };
    const setChecked = (sel: string, v: boolean) => {
      const el = s.querySelector<HTMLInputElement>(sel);
      if (el) el.checked = v;
    };

    setVal('[data-s="id"]', model.id);
    setVal('[data-s="title"]', model.title);
    setVal('[data-s="translationKey"]', model.translationKey);
    setVal('[data-s="feedback"]', model.feedback);
    setVal('[data-s="questionsPerPage"]', String(model.questionsPerPage));
    setVal('[data-s="perPageOptions"]', model.perPageOptions.join(', '));
    setVal('[data-s="defaultPoints"]', String(model.defaultPoints));
    setVal('[data-s="passingScore"]', String(model.passingScore));
    setVal('[data-s="timeLimit"]', String(model.timeLimit));
    setVal('[data-s="questionTimeLimit"]', String(model.questionTimeLimit));
    setVal('[data-s="timerMode"]', model.timerMode);
    setVal('[data-s="onTimeout"]', model.onTimeout);
    setVal('[data-s="maxRetries"]', model.maxRetries === null ? '' : String(model.maxRetries));
    setVal('[data-s="showExplanations"]', model.showExplanations);
    setVal('[data-s="multipleScoring"]', model.multipleScoring);

    setChecked('[data-s="allowSkip"]', model.allowSkip);
    setChecked('[data-s="allowFlagging"]', model.allowFlagging);
    setChecked('[data-s="lockChecked"]', model.lockChecked);
    setChecked('[data-s="allowReset"]', model.allowReset);
    setChecked('[data-s="allowFocusMode"]', model.allowFocusMode);
    setChecked('[data-s="shuffleQuestions"]', model.shuffleQuestions);
    setChecked('[data-s="shuffleOptions"]', model.shuffleOptions);
    setChecked('[data-s="liveScore"]', model.liveScore);
  }

  const settingsPanel = root.querySelector('[data-designer-panel="settings"]') as HTMLElement;
  settingsPanel.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement;
    const key = target.dataset.s;
    if (!key) return;

    switch (key) {
      case 'id':
        model.id = target.value;
        break;
      case 'title':
        model.title = target.value;
        break;
      case 'translationKey':
        model.translationKey = target.value;
        break;
      case 'feedback':
        model.feedback = target.value as FeedbackMode;
        break;
      case 'questionsPerPage':
        model.questionsPerPage =
          target.value === 'all' ? 'all' : Math.max(1, Number(target.value) || 5);
        break;
      case 'perPageOptions': {
        const parsed = target.value
          .split(',')
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)
          .map((x): PerPageOption | null =>
            x === 'all' ? 'all' : Number(x) > 0 ? Number(x) : null,
          )
          .filter((x): x is PerPageOption => x !== null);
        if (parsed.length > 0) model.perPageOptions = parsed;
        break;
      }
      case 'defaultPoints':
        model.defaultPoints = Math.max(0, Number(target.value) || 0);
        break;
      case 'passingScore':
        model.passingScore = Math.min(100, Math.max(0, Number(target.value) || 0));
        break;
      case 'timeLimit':
        model.timeLimit = Math.max(0, Number(target.value) || 0);
        break;
      case 'questionTimeLimit':
        model.questionTimeLimit = Math.max(0, Number(target.value) || 0);
        break;
      case 'timerMode':
        model.timerMode = target.value as TimerMode;
        break;
      case 'onTimeout':
        model.onTimeout = target.value as TimeoutAction;
        break;
      case 'maxRetries':
        model.maxRetries =
          target.value.trim() === '' ? null : Math.max(0, Number(target.value) || 0);
        break;
      case 'showExplanations':
        model.showExplanations = target.value as ShowExplanationsMode;
        break;
      case 'multipleScoring':
        model.multipleScoring = target.value as MultipleScoringMode;
        break;
      case 'allowSkip':
        model.allowSkip = (target as HTMLInputElement).checked;
        break;
      case 'allowFlagging':
        model.allowFlagging = (target as HTMLInputElement).checked;
        break;
      case 'lockChecked':
        model.lockChecked = (target as HTMLInputElement).checked;
        break;
      case 'allowReset':
        model.allowReset = (target as HTMLInputElement).checked;
        break;
      case 'allowFocusMode':
        model.allowFocusMode = (target as HTMLInputElement).checked;
        break;
      case 'shuffleQuestions':
        model.shuffleQuestions = (target as HTMLInputElement).checked;
        break;
      case 'shuffleOptions':
        model.shuffleOptions = (target as HTMLInputElement).checked;
        break;
      case 'liveScore':
        model.liveScore = (target as HTMLInputElement).checked;
        break;
    }
    saveDraft();
  });

  // -------------------------------------------------------------------------
  // Live Preview Tab (constructs real Quiz DOM + runs QuizRunner)
  // -------------------------------------------------------------------------
  const previewHost = root.querySelector('[data-preview-host]') as HTMLElement;
  root.querySelector('[data-action="refresh-preview"]')?.addEventListener('click', renderPreview);

  function renderPreview(): void {
    const config: QuizConfig = {
      storageKey: `preview::${model.id || 'draft'}`,
      version: '0',
      title: model.title,
      feedback: model.feedback,
      questionsPerPage: model.questionsPerPage,
      perPageOptions: model.perPageOptions,
      allowSkip: model.allowSkip,
      allowFlagging: model.allowFlagging,
      lockChecked: model.lockChecked,
      timeLimit: model.timeLimit,
      questionTimeLimit: model.questionTimeLimit,
      timerMode: model.timerMode,
      onTimeout: model.onTimeout,
      maxRetries: model.maxRetries ?? Infinity,
      allowReset: model.allowReset,
      allowFocusMode: model.allowFocusMode,
      shuffleQuestions: model.shuffleQuestions,
      shuffleOptions: model.shuffleOptions,
      defaultPoints: model.defaultPoints,
      passingScore: model.passingScore,
      liveScore: model.liveScore,
      showExplanations: model.showExplanations,
      multipleScoring: model.multipleScoring,
    };

    const questionsHtml = model.questions
      .map((q) => {
        const ptsAttr = q.points !== undefined ? `data-q-points="${q.points}"` : '';
        const msAttr = q.multipleScoring ? `data-q-multiple-scoring="${q.multipleScoring}"` : '';
        const textAttr =
          q.type === 'text'
            ? `data-q-text="${encodeQuizPayload({
                accepted: q.accepted,
                match: q.textMatch,
                caseSensitive: q.caseSensitive,
                tolerance: q.tolerance,
                placeholder: q.placeholder,
              })}"`
            : '';

        let optionsOrPairsHtml = '';
        if (
          q.type === 'single' ||
          q.type === 'multiple' ||
          q.type === 'boolean' ||
          q.type === 'order'
        ) {
          optionsOrPairsHtml = q.options
            .map((opt, idx) => {
              const key = encodeQuizPayload({ c: opt.correct, o: opt.order || idx + 1 });
              return `
                <div class="chirpy-quiz-option border-base-300 bg-base-100 hover:border-primary/60 flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition" data-opt-id="${escapeHtml(opt.id)}" data-opt-key="${key}">
                  <div data-opt-control class="mt-0.5 flex shrink-0 items-center gap-1"></div>
                  <div class="chirpy-quiz-option-content min-w-0 flex-1">${renderQuizPreviewMarkdown(opt.body)}</div>
                </div>
              `;
            })
            .join('');
        } else if (q.type === 'match') {
          optionsOrPairsHtml = q.matchPairs
            .map((pair) => {
              const key = encodeQuizPayload({ r: pair.id });
              return `
                <div class="chirpy-quiz-match-pair" data-pair-id="${escapeHtml(pair.id)}" data-pair-key="${key}">
                  <div class="chirpy-quiz-match-left min-w-0">${renderQuizPreviewMarkdown(pair.left)}</div>
                  <div class="chirpy-quiz-match-right min-w-0">${renderQuizPreviewMarkdown(pair.right)}</div>
                </div>
              `;
            })
            .join('');
        }

        const expHtml = q.explanation.trim()
          ? `
            <div class="chirpy-quiz-explanation border-info/30 bg-info/10 mt-4 hidden rounded-lg border p-3.5 text-sm">
              <div class="text-info mb-1.5 font-semibold">${escapeHtml(labels.explanationLabel || 'Explanation')}</div>
              <div class="chirpy-quiz-explanation-content">${renderQuizPreviewMarkdown(q.explanation)}</div>
            </div>
          `
          : '';

        return `
          <div class="chirpy-quiz-question border-base-300 bg-base-200/30 rounded-xl border p-4 sm:p-5" data-q-id="${escapeHtml(q.id)}" data-q-type="${q.type}" ${ptsAttr} ${msAttr} ${textAttr}>
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span data-q-num class="badge badge-sm badge-neutral font-mono"></span>
                <span data-q-pts class="badge badge-sm badge-outline font-mono"></span>
                <span data-q-status class="badge badge-sm hidden"></span>
              </div>
              <button type="button" data-q-flag class="btn btn-ghost btn-xs gap-1" aria-pressed="false">
                ${escapeHtml(labels.flagLabel || 'Flag')}
              </button>
            </div>
            <div class="chirpy-quiz-body">
              ${renderQuizPreviewMarkdown(q.prompt)}
              ${optionsOrPairsHtml}
              ${expHtml}
            </div>
            <div class="mt-3 flex justify-end">
              <button type="button" data-q-check class="btn btn-sm btn-primary btn-outline hidden">
                ${escapeHtml(labels.checkLabel || 'Check')}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    previewHost.innerHTML = `
      <section
        class="chirpy-quiz border-base-300 bg-base-100 rounded-xl border p-4 shadow-sm sm:p-6"
        data-quiz-root
        data-quiz-ephemeral="true"
        data-quiz-config="${encodeQuizPayload(config)}"
        data-quiz-i18n="${escapeHtml(JSON.stringify(quizI18n))}"
      >
        <div class="chirpy-embed-focus-inner">
        <div data-quiz-history-banner class="border-base-300 bg-base-200/70 mb-4 hidden rounded-lg border px-3 py-2"></div>
        <header class="border-base-300 mb-4 flex flex-col gap-3 border-b pb-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              ${model.title ? `<h2 class="text-base-content m-0 text-lg font-bold">${escapeHtml(model.title)}</h2>` : ''}
              <span data-quiz-attempt-badge class="badge badge-sm badge-ghost font-mono"></span>
              <span data-quiz-practice-badge class="badge badge-sm badge-warning hidden"></span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span data-quiz-live-score class="badge badge-primary badge-soft font-semibold"></span>
              <div data-quiz-timer-box class="badge badge-outline hidden gap-1.5 font-mono">
                <span data-quiz-timer-text></span>
                <button type="button" data-quiz-pause class="btn btn-ghost btn-xs ml-1 hidden h-5 min-h-0 px-1.5 text-xs">${escapeHtml(labels.pauseLabel || 'Pause')}</button>
              </div>
              <label class="flex items-center gap-1.5 text-xs">
                <span class="text-base-content/70">${escapeHtml(labels.perPageLabel || 'Per page')}:</span>
                <select data-quiz-per-page class="select select-bordered select-xs w-auto"></select>
              </label>
              ${
                model.allowFocusMode
                  ? `<button type="button" data-quiz-focus-toggle data-enter-label="${escapeHtml(quizI18n.focusMode || 'Focus mode')}" data-exit-label="${escapeHtml(quizI18n.exitFocus || 'Exit focus')}" class="btn btn-xs btn-ghost border-base-300 gap-1 border" aria-pressed="false">
                <span data-embed-focus-label>${escapeHtml(quizI18n.focusMode || 'Focus mode')}</span>
              </button>`
                  : ''
              }
            </div>
          </div>
          <progress data-quiz-progress class="progress progress-primary h-1.5 w-full" value="0" max="1"></progress>
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-base-content/70 text-xs font-medium">${escapeHtml(quizI18n.navigatorHint || 'Jump to question:')}</span>
              <div class="flex flex-wrap items-center gap-1.5" data-quiz-nav-pills></div>
            </div>
            <div class="text-base-content/60 flex flex-wrap items-center gap-3 text-[11px]">
              <span class="inline-flex items-center gap-1"><span class="ring-primary inline-block h-2.5 w-2.5 rounded-sm ring-2"></span>${escapeHtml(quizI18n.legendCurrent || 'Current page')}</span>
              <span class="inline-flex items-center gap-1"><span class="bg-info inline-block h-2.5 w-2.5 rounded-sm"></span>${escapeHtml(quizI18n.legendAnswered || 'Answered')}</span>
              <span class="inline-flex items-center gap-1"><span class="bg-success inline-block h-2.5 w-2.5 rounded-sm"></span>${escapeHtml(quizI18n.correct || 'Correct')}</span>
              <span class="inline-flex items-center gap-1"><span class="bg-error inline-block h-2.5 w-2.5 rounded-sm"></span>${escapeHtml(quizI18n.incorrect || 'Incorrect')}</span>
            </div>
          </div>
        </header>
        <div data-quiz-notice class="hidden" role="status"></div>
        <div data-quiz-paused-overlay class="border-base-300 bg-base-200/60 my-4 hidden rounded-xl border p-8 text-center">
          <p class="text-base-content mb-1 text-lg font-bold">${escapeHtml(labels.pausedTitle || 'Quiz paused')}</p>
          <p class="text-base-content/70 mb-4 text-sm">${escapeHtml(labels.pausedBody || 'Resume when ready.')}</p>
          <button type="button" data-quiz-resume class="btn btn-primary btn-sm">${escapeHtml(labels.resumeLabel || 'Resume')}</button>
        </div>
        <div data-quiz-questions class="space-y-4">${questionsHtml}</div>
        <footer data-quiz-footer class="border-base-300 mt-5 space-y-3 border-t pt-4">
          <div class="flex items-center justify-between gap-2">
            <button type="button" data-quiz-prev class="btn btn-sm btn-outline">← ${escapeHtml(labels.prevLabel || 'Previous')}</button>
            <span data-quiz-page-info class="text-base-content/70 font-mono text-xs"></span>
            <button type="button" data-quiz-next class="btn btn-sm btn-primary">${escapeHtml(labels.nextLabel || 'Next')} →</button>
          </div>
          <div class="border-base-300/70 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <button type="button" data-quiz-reset class="btn btn-xs btn-ghost text-error">${escapeHtml(labels.resetLabel || 'Reset')}</button>
            <button type="button" data-quiz-submit class="btn btn-sm btn-outline">${escapeHtml(labels.submitLabel || 'Submit')}</button>
          </div>
        </footer>
        <dialog data-quiz-dialog closedby="any" aria-labelledby="quiz-preview-dialog-title" class="chirpy-quiz-dialog border-base-300 bg-base-100 text-base-content m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border p-0 shadow-xl">
          <form method="dialog" class="space-y-4 p-5">
            <h1 id="quiz-preview-dialog-title" data-quiz-dialog-title class="m-0 text-lg font-bold"></h1>
            <p data-quiz-dialog-body class="text-base-content/80 m-0 text-sm leading-relaxed"></p>
            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button type="submit" value="cancel" data-quiz-dialog-cancel autofocus class="btn btn-sm btn-ghost">${escapeHtml(quizI18n.cancel || 'Cancel')}</button>
              <button type="submit" value="confirm" data-quiz-dialog-confirm class="btn btn-sm btn-primary">OK</button>
            </div>
          </form>
        </dialog>
        <div data-quiz-summary class="mt-5 hidden"></div>
        </div>
      </section>
    `;

    initQuizRunners(previewHost);
    document.dispatchEvent(new CustomEvent('chirpy:reveal'));
  }

  // -------------------------------------------------------------------------
  // Import / Export Tab
  // -------------------------------------------------------------------------
  const snippetOut = root.querySelector('[data-export-snippet]') as HTMLTextAreaElement;
  const postOut = root.querySelector('[data-export-post]') as HTMLTextAreaElement;
  const importInput = root.querySelector('[data-import-input]') as HTMLTextAreaElement;
  const importStatus = root.querySelector('[data-import-status]') as HTMLElement;

  function refreshExportOutputs(): void {
    snippetOut.value = serializeQuizToMdx(model);
    postOut.value = serializeQuizPostToMdx(model, postMeta);
  }

  const exportPanel = root.querySelector('[data-designer-panel="export"]') as HTMLElement;
  exportPanel.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    const key = t.dataset.pm;
    if (!key) return;
    if (key === 'title') postMeta.title = t.value;
    if (key === 'description') postMeta.description = t.value;
    if (key === 'pubDate') postMeta.pubDate = t.value;
    if (key === 'translationKey') postMeta.translationKey = t.value;
    if (key === 'tags') {
      postMeta.tags = t.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (key === 'categories') {
      postMeta.categories = t.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    refreshExportOutputs();
  });

  root.querySelector('[data-action="copy-snippet"]')?.addEventListener('click', (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    void navigator.clipboard.writeText(snippetOut.value).then(() => {
      btn.textContent = labels.copied;
      window.setTimeout(() => (btn.textContent = labels.copySnippet), 1500);
    });
  });

  root.querySelector('[data-action="copy-post"]')?.addEventListener('click', (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    void navigator.clipboard.writeText(postOut.value).then(() => {
      btn.textContent = labels.copied;
      window.setTimeout(() => (btn.textContent = labels.copyPost), 1500);
    });
  });

  root.querySelector('[data-action="download-post"]')?.addEventListener('click', () => {
    const slug = (postMeta.translationKey || model.id || 'quiz-post')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([postOut.value], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'quiz-post'}.mdx`;
    a.click();
    URL.revokeObjectURL(url);
  });

  root.querySelector('[data-action="import-mdx"]')?.addEventListener('click', () => {
    const parsed = parseQuizFromMdx(importInput.value);
    if (!parsed) {
      importStatus.className = 'text-xs text-error mt-1';
      importStatus.textContent = labels.importError;
      return;
    }
    model = parsed;
    activeQIdx = 0;
    saveDraft();
    syncAllForms();
    importStatus.className = 'text-xs text-success mt-1';
    importStatus.textContent = labels.importSuccess;
    switchTab('questions');
  });

  root.querySelector<HTMLInputElement>('[data-import-file]')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    void file.text().then((txt) => {
      importInput.value = txt;
    });
  });

  function syncAllForms(): void {
    renderQuestionList();
    renderQuestionEditor();
    bindSettingsForm();
    refreshExportOutputs();
  }

  syncAllForms();
}
