/**
 * Client-side rich Markdown preview renderer for `/quiz-designer`.
 * Only bundled on the unlisted `/quiz-designer` route — never on blog posts.
 * Supports: code fences, Mermaid wrappers, KaTeX math ($...$ / $$...$$),
 * daisyUI alert blocks, headings, lists, blockquotes, tables, images, and links.
 */

import katex from 'katex';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInline(raw: string): string {
  // Extract inline code and math tokens first so markdown emphasis doesn't corrupt them.
  const tokens: string[] = [];
  const stash = (html: string): string => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000TOK${idx}\u0000`;
  };

  let text = raw.replace(/`([^`]+)`/g, (_, code: string) =>
    stash(
      `<code class="bg-base-200 rounded px-1.5 py-0.5 font-mono text-[0.875em]">${escapeHtml(code)}</code>`,
    ),
  );

  text = text.replace(/\$([^\s$][^$\n]*?)\$/g, (full, expr: string) => {
    try {
      return stash(katex.renderToString(expr, { displayMode: false, throwOnError: false }));
    } catch {
      return full;
    }
  });

  text = escapeHtml(text);

  // Images ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt: string, url: string) => {
    if (!/^(https?:|\/|\.\/|\.\.\/)/i.test(url)) return escapeHtml(alt);
    return `<img src="${url}" alt="${alt}" class="my-2 max-h-64 rounded-lg border border-base-300 object-contain" loading="lazy" />`;
  });

  // Links [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    if (!/^(https?:|\/|#)/i.test(url)) return label;
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="link link-primary">${label}</a>`;
  });

  text = text
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');

  // Restore stashed HTML tokens
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u0000TOK(\d+)\u0000/g, (_, i: string) => tokens[Number(i)] ?? '');
}

function renderAlertBlock(body: string): string {
  const lines = body.split('\n');
  let type = 'info';
  let style = '';
  let title = '';
  const descLines: string[] = [];

  for (const line of lines) {
    const m = line.match(/^(type|style|title|description|direction|icon|class)\s*:\s*(.*)$/);
    if (m) {
      const [, key, val] = m;
      if (key === 'type' && ['info', 'success', 'warning', 'error'].includes(val.trim())) {
        type = val.trim();
      } else if (key === 'style' && ['soft', 'outline', 'dash'].includes(val.trim())) {
        style = `alert-${val.trim()}`;
      } else if (key === 'title') {
        title = val.trim();
      } else if (key === 'description') {
        descLines.push(val.trim());
      }
    } else if (line.trim()) {
      descLines.push(line);
    }
  }

  const desc = descLines.join(' ').trim();
  const titleHtml = title ? `<div class="font-semibold">${escapeHtml(title)}</div>` : '';
  const descHtml = desc ? `<div class="text-sm">${renderInline(desc)}</div>` : '';
  return `<div role="alert" class="alert alert-${type} ${style} my-2"><div>${titleHtml}${descHtml}</div></div>`;
}

/** Render a rich Markdown string (with code, mermaid, math, alerts) to safe HTML. */
export function renderQuizPreviewMarkdown(src: string): string {
  if (!src || !src.trim()) return '';

  const blockTokens: string[] = [];
  const stashBlock = (html: string): string => {
    const idx = blockTokens.length;
    blockTokens.push(html);
    return `\n\u0000BLK${idx}\u0000\n`;
  };

  // 1. Fenced code blocks (```lang ... ```)
  let working = src.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang: string, body: string) => {
    const cleanLang = lang.trim().toLowerCase();
    const trimmed = body.replace(/\n$/, '');
    if (cleanLang === 'mermaid') {
      const esc = escapeHtml(trimmed);
      return stashBlock(
        `<div class="chirpy-mermaid-wrapper my-2" data-mermaid-src="${esc}"><div class="chirpy-mermaid">${esc}</div></div>`,
      );
    }
    if (cleanLang === 'alert') {
      return stashBlock(renderAlertBlock(trimmed));
    }
    const badge = cleanLang
      ? `<div class="border-base-300 bg-base-200/70 text-base-content/70 flex items-center justify-between border-b px-3 py-1 font-mono text-[11px]"><span>${escapeHtml(cleanLang)}</span></div>`
      : '';
    return stashBlock(
      `<div class="border-base-300 bg-base-200/40 my-2 overflow-hidden rounded-lg border">${badge}<pre class="overflow-x-auto p-3 font-mono text-xs leading-relaxed"><code>${escapeHtml(trimmed)}</code></pre></div>`,
    );
  });

  // 2. Display math blocks ($$ ... $$)
  working = working.replace(/\$\$\n?([\s\S]*?)\n?\$\$/g, (_, expr: string) => {
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
      });
      return stashBlock(`<div class="my-2 overflow-x-auto py-1">${rendered}</div>`);
    } catch {
      return stashBlock(`<pre class="text-xs">${escapeHtml(expr)}</pre>`);
    }
  });

  // 3. Line-by-line block parsing
  const lines = working.split('\n');
  const htmlParts: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Stashed block token
    // eslint-disable-next-line no-control-regex
    const blkMatch = trimmed.match(/^\u0000BLK(\d+)\u0000$/);
    if (blkMatch) {
      htmlParts.push(blockTokens[Number(blkMatch[1])] ?? '');
      i++;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-lg font-bold mt-2 mb-1'
          : level === 2
            ? 'text-base font-bold mt-2 mb-1'
            : 'text-sm font-semibold mt-1.5 mb-0.5';
      htmlParts.push(`<h${level} class="${cls}">${renderInline(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      htmlParts.push(
        `<blockquote class="border-primary/50 bg-base-200/40 my-2 border-l-4 px-3 py-1.5 text-sm italic">${renderInline(quoteLines.join(' '))}</blockquote>`,
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*]\s+/, ''))}</li>`);
        i++;
      }
      htmlParts.push(`<ul class="my-1.5 list-disc space-y-1 pl-5 text-sm">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
      }
      htmlParts.push(
        `<ol class="my-1.5 list-decimal space-y-1 pl-5 text-sm">${items.join('')}</ol>`,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      // eslint-disable-next-line no-control-regex
      !/^\u0000BLK\d+\u0000$/.test(lines[i].trim()) &&
      !/^(#{1,4}\s+|>\s?|[-*]\s+|\d+\.\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    htmlParts.push(`<p class="my-1.5 leading-relaxed">${renderInline(paraLines.join(' '))}</p>`);
  }

  return htmlParts.join('\n');
}
