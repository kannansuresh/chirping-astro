import type { AdSenseConfig } from '../types/config';

export type AdVariant = 'display' | 'in-article' | 'sidebar';

export interface PostAdInput {
  ads?: boolean;
  adPlacement?: 'auto' | 'end-only' | 'none';
  unlisted?: boolean;
}

export interface PostAdPolicy {
  /** Whether AdSense is active on this post at all (controls script & slots). */
  enabled: boolean;
  /** Whether to render the end-of-post unit (between PostNav and Giscus). */
  showEndAd: boolean;
  /** Number of automatic mid-article units to inject (0, 1, or 2). */
  midArticleCount: 0 | 1 | 2;
}

export interface BuildAdSlotOptions {
  client: string;
  slot: string;
  variant: AdVariant;
  label: string;
  regionLabel: string;
  useInArticleLayout?: boolean;
}

/**
 * Count prose words in a Markdown/MDX body while stripping fenced code blocks,
 * MDX import/export lines, and HTML/JSX tags so code-heavy tutorials are not
 * misclassified as long-form prose.
 */
export function countProseWords(markdownBody: string): number {
  if (!markdownBody) return 0;
  const cleaned = markdownBody
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/^\s*(?:import|export)\s+[^\n]*$/gm, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`]/g, '')
    .replace(/[#>`|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 0;
  return cleaned.split(' ').filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

/**
 * Resolve per-post AdSense visibility and mid-article ad count.
 */
export function resolvePostAdPolicy(
  postData: PostAdInput,
  config: AdSenseConfig,
  proseWords: number,
  isProd = import.meta.env.PROD,
): PostAdPolicy {
  const disabled: PostAdPolicy = { enabled: false, showEndAd: false, midArticleCount: 0 };

  if (!isProd || !config.enabled || !config.client.trim()) {
    return disabled;
  }

  if (postData.adPlacement === 'none' || postData.ads === false) {
    return disabled;
  }

  // Unlisted posts stay ad-free by default unless explicitly opted in with `ads: true`.
  if (postData.unlisted && postData.ads !== true) {
    return disabled;
  }

  const hasDisplaySlot = Boolean(config.slot.trim());
  const hasMidSlot = Boolean((config.inArticleSlot ?? config.slot).trim());

  if (!hasDisplaySlot && !hasMidSlot) {
    return disabled;
  }

  const showEndAd = hasDisplaySlot;
  const midArticleEnabled = config.midArticle?.enabled ?? true;
  const minWordsForOne = config.midArticle?.minWordsForOne ?? 600;
  const minWordsForTwo = config.midArticle?.minWordsForTwo ?? 1600;

  if (postData.adPlacement === 'end-only' || !midArticleEnabled || !hasMidSlot) {
    return {
      enabled: showEndAd,
      showEndAd,
      midArticleCount: 0,
    };
  }

  let midArticleCount: 0 | 1 | 2 = 0;
  if (proseWords >= minWordsForTwo) {
    midArticleCount = 2;
  } else if (proseWords >= minWordsForOne) {
    midArticleCount = 1;
  }

  return {
    enabled: showEndAd || midArticleCount > 0,
    showEndAd,
    midArticleCount,
  };
}

function escapeAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Build consistent, theme-aware, CLS-safe AdSense container HTML used by both
 * `<AdSense />` and build-time mid-article injection.
 */
export function buildAdSlotHtml(options: BuildAdSlotOptions): string {
  const { client, slot, variant, label, regionLabel, useInArticleLayout = false } = options;

  const isInArticleFluid = variant === 'in-article' && useInArticleLayout;
  const variantClass = `chirpy-ad-slot--${variant}`;
  const marginClass = variant === 'sidebar' ? 'mt-6' : 'my-8';

  const insAttrs = [
    'class="adsbygoogle"',
    `style="${isInArticleFluid ? 'display:block; width:100%; text-align:center;' : 'display:block; width:100%;'}"`,
    `data-ad-client="${escapeAttr(client)}"`,
    `data-ad-slot="${escapeAttr(slot)}"`,
  ];

  if (isInArticleFluid) {
    insAttrs.push('data-ad-layout="in-article"', 'data-ad-format="fluid"');
  } else if (variant === 'sidebar') {
    insAttrs.push('data-ad-format="auto"', 'data-full-width-responsive="false"');
  } else {
    insAttrs.push('data-ad-format="auto"', 'data-full-width-responsive="true"');
  }

  return [
    `<aside class="chirpy-ad-slot ${variantClass} not-prose ${marginClass}" aria-label="${escapeAttr(regionLabel)}" data-adsense-slot data-ad-variant="${variant}">`,
    `<p class="chirpy-ad-slot__label">${escapeAttr(label)}</p>`,
    `<div class="chirpy-ad-slot__frame">`,
    `<ins ${insAttrs.join(' ')}></ins>`,
    `</div>`,
    `</aside>`,
  ].join('');
}

interface Range {
  start: number;
  end: number;
}

/**
 * Compute character ranges inside containers where we should never inject ads
 * (code blocks, blockquotes, lists, tables, figures, callouts, quizzes, scripts).
 */
function findProtectedRanges(html: string): Range[] {
  const ranges: Range[] = [];
  const protectedTags = [
    'pre',
    'blockquote',
    'table',
    'figure',
    'ul',
    'ol',
    'aside',
    'dialog',
    'script',
    'style',
  ];

  for (const tag of protectedTags) {
    const tokenRe = new RegExp(`<(\\/?)${tag}\\b[^>]*>`, 'gi');
    let depth = 0;
    let blockStart = -1;
    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(html)) !== null) {
      const isClosing = match[1] === '/';
      if (!isClosing) {
        if (depth === 0) blockStart = match.index;
        depth++;
      } else if (depth > 0) {
        depth--;
        if (depth === 0 && blockStart !== -1) {
          ranges.push({ start: blockStart, end: match.index + match[0].length });
          blockStart = -1;
        }
      }
    }
  }

  // Also protect alert boxes, callouts, expressive-code, quizzes, and embeds.
  const divOpenRe = /<(\/?)div\b([^>]*)>/gi;
  const protectedDivStack: Array<{ start: number; protected: boolean }> = [];
  let divMatch: RegExpExecArray | null;
  while ((divMatch = divOpenRe.exec(html)) !== null) {
    const isClosing = divMatch[1] === '/';
    if (!isClosing) {
      const attrs = divMatch[2] ?? '';
      const isProtected =
        /\b(?:role=["']alert["']|chirpy-quiz|chirpy-embed|callout|expressive-code|chirpy-table-wrapper|chirpy-mermaid)\b/i.test(
          attrs,
        );
      protectedDivStack.push({ start: divMatch.index, protected: isProtected });
    } else if (protectedDivStack.length > 0) {
      const popped = protectedDivStack.pop()!;
      if (popped.protected) {
        ranges.push({ start: popped.start, end: divMatch.index + divMatch[0].length });
      }
    }
  }

  return ranges;
}

function isInsideRanges(pos: number, ranges: Range[]): boolean {
  return ranges.some((r) => pos > r.start && pos < r.end);
}

/**
 * Inject 1 or 2 mid-article AdSense blocks into rendered article HTML at natural
 * section breaks (`<h2>` headings, falling back to safe top-level `</p>` breaks).
 *
 * Skips injection if the HTML already contains a manual `data-adsense-slot`.
 */
export function injectMidArticleAds(html: string, count: 0 | 1 | 2, adHtml: string): string {
  if (count <= 0 || !adHtml || !html) return html;

  // Respect real manual `<AdSense />` placements inside MDX posts to prevent stacked ads,
  // without false-matching literal `data-adsense-slot` text inside prose/code examples.
  if (/<(?:aside|div)\b[^>]*\bdata-adsense-slot\b/i.test(html)) return html;

  const totalLen = html.length;
  if (totalLen < 200) return html;

  const protectedRanges = findProtectedRanges(html);

  // 1. Collect safe <h2> candidates (skip the very first <h2> so ads never precede section 1).
  const h2Candidates: number[] = [];
  const h2Re = /<h2\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = h2Re.exec(html)) !== null) {
    if (!isInsideRanges(match.index, protectedRanges)) {
      h2Candidates.push(match.index);
    }
  }

  const usableH2 = h2Candidates.slice(1);

  const pickClosest = (candidates: number[], targetPos: number, minPos: number, maxPos: number) => {
    let best: number | null = null;
    let bestDist = Infinity;
    for (const pos of candidates) {
      if (pos < minPos || pos > maxPos) continue;
      const dist = Math.abs(pos - targetPos);
      if (dist < bestDist) {
        bestDist = dist;
        best = pos;
      }
    }
    return best;
  };

  let chosenPositions: number[] = [];

  if (usableH2.length >= count) {
    if (count === 1) {
      const picked = pickClosest(usableH2, totalLen * 0.45, totalLen * 0.18, totalLen * 0.85);
      if (picked !== null) chosenPositions = [picked];
    } else {
      const first = pickClosest(usableH2, totalLen * 0.35, totalLen * 0.15, totalLen * 0.58);
      const minGap = Math.max(900, totalLen * 0.2);
      const secondMin =
        first !== null ? Math.max(totalLen * 0.52, first + minGap) : totalLen * 0.52;
      const second = pickClosest(usableH2, totalLen * 0.7, secondMin, totalLen * 0.88);
      if (first !== null) chosenPositions.push(first);
      if (second !== null && second !== first) chosenPositions.push(second);
    }
  }

  // 2. Fallback to safe top-level </p> breaks if not enough <h2> section breaks exist.
  if (chosenPositions.length === 0) {
    const pCandidates: number[] = [];
    const pRe = /<\/p>/gi;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRe.exec(html)) !== null) {
      const afterPos = pMatch.index + pMatch[0].length;
      if (!isInsideRanges(pMatch.index, protectedRanges)) {
        const afterSlice = html.slice(afterPos).trimStart();
        // Avoid placing right before media/code/closing tags.
        if (!/^<(?:figure|pre|table|div|h[1-6]|\/)/i.test(afterSlice)) {
          pCandidates.push(afterPos);
        }
      }
    }

    if (pCandidates.length > 0) {
      if (count === 1) {
        const picked = pickClosest(pCandidates, totalLen * 0.45, totalLen * 0.2, totalLen * 0.82);
        if (picked !== null) chosenPositions = [picked];
      } else {
        const first = pickClosest(pCandidates, totalLen * 0.35, totalLen * 0.18, totalLen * 0.55);
        const minGap = Math.max(900, totalLen * 0.2);
        const secondMin =
          first !== null ? Math.max(totalLen * 0.52, first + minGap) : totalLen * 0.52;
        const second = pickClosest(pCandidates, totalLen * 0.7, secondMin, totalLen * 0.86);
        if (first !== null) chosenPositions.push(first);
        if (second !== null && second !== first) chosenPositions.push(second);
      }
    }
  }

  if (chosenPositions.length === 0) return html;

  // Insert from back to front so earlier character indices stay valid.
  const sortedDesc = [...new Set(chosenPositions)].sort((a, b) => b - a);
  let output = html;
  for (const pos of sortedDesc) {
    output = `${output.slice(0, pos)}${adHtml}${output.slice(pos)}`;
  }
  return output;
}

/**
 * Convert an AdSense client ID (`ca-pub-123456...` or `pub-123456...`) into
 * a validated `pub-...` publisher ID for `ads.txt`.
 */
export function normalizePublisherId(client: string): string | null {
  const trimmed = client.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith('ca-pub-') ? trimmed.slice(3) : trimmed;
  return /^pub-\d{10,20}$/.test(normalized) ? normalized : null;
}

/**
 * Generate IAB-compliant `ads.txt` contents from `ADSENSE` config.
 */
export function buildAdsTxtContent(
  config: Pick<AdSenseConfig, 'enabled' | 'client' | 'adsTxtExtra'>,
): string {
  const lines: string[] = [];

  if (config.enabled) {
    const pubId = normalizePublisherId(config.client);
    if (pubId) {
      lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
    }
  }

  for (const extra of config.adsTxtExtra ?? []) {
    const trimmed = extra.trim();
    if (trimmed && !lines.includes(trimmed)) {
      lines.push(trimmed);
    }
  }

  if (lines.length === 0) {
    return '# No authorized digital sellers configured (AdSense is disabled).\n';
  }

  return `${lines.join('\n')}\n`;
}
