/* global document, CustomEvent, KeyboardEvent, HTMLElement, HTMLButtonElement, ParentNode */
/**
 * Shared Focus Mode controller for `<EmbedFrame>` and `<Quiz>`.
 * Bundled only on pages that render a focus-mode-enabled embed or quiz.
 */

let globalListenersBound = false;

export interface FocusModeLabels {
  enter: string;
  exit: string;
}

export function setFocusModeElement(
  root: HTMLElement,
  btn: HTMLButtonElement | null,
  enable: boolean,
  labels?: FocusModeLabels,
): void {
  if (enable) {
    root.dataset.embedFocused = 'true';
  } else {
    delete root.dataset.embedFocused;
  }

  if (btn) {
    const enterLabel = labels?.enter || btn.dataset.enterLabel || 'Focus mode';
    const exitLabel = labels?.exit || btn.dataset.exitLabel || 'Exit focus';
    const activeLabel = enable ? exitLabel : enterLabel;

    btn.setAttribute('aria-pressed', String(enable));
    btn.title = activeLabel;
    const labelEl = btn.querySelector<HTMLElement>('[data-embed-focus-label]');
    if (labelEl) labelEl.textContent = activeLabel;
    btn.querySelector<HTMLElement>('[data-embed-focus-enter]')?.classList.toggle('hidden', enable);
    btn.querySelector<HTMLElement>('[data-embed-focus-exit]')?.classList.toggle('hidden', !enable);
  }

  if (enable) {
    root.scrollTop = 0;
  }
  document.dispatchEvent(new CustomEvent('chirpy:reveal'));
}

export function ensureGlobalFocusModeListeners(): void {
  if (globalListenersBound) return;
  globalListenersBound = true;

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    // Never exit focus mode while a native modal <dialog> is open on top.
    if (document.querySelector('dialog[open]')) return;

    const active = document.querySelector<HTMLElement>('[data-embed-focused="true"]');
    if (!active) return;

    const btn = active.querySelector<HTMLButtonElement>(
      '[data-embed-focus-toggle], [data-quiz-focus-toggle]',
    );
    setFocusModeElement(active, btn, false);
  });

  document.addEventListener('astro:before-preparation', () => {
    document.querySelectorAll<HTMLElement>('[data-embed-focused="true"]').forEach((active) => {
      const btn = active.querySelector<HTMLButtonElement>(
        '[data-embed-focus-toggle], [data-quiz-focus-toggle]',
      );
      setFocusModeElement(active, btn, false);
    });
  });
}

export function initFocusModeFrames(scope: ParentNode = document): void {
  ensureGlobalFocusModeListeners();

  scope.querySelectorAll<HTMLElement>('[data-embed-focus-root="true"]').forEach((root) => {
    const btn = root.querySelector<HTMLButtonElement>('[data-embed-focus-toggle]');
    if (!btn || btn.dataset.focusBound === 'true') return;
    btn.dataset.focusBound = 'true';

    btn.addEventListener('click', () => {
      const isActive = root.dataset.embedFocused === 'true';
      setFocusModeElement(root, btn, !isActive);
    });
  });
}
