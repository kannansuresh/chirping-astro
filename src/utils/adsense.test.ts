import { describe, expect, test } from 'bun:test';
import type { AdSenseConfig } from '../types/config';
import {
  buildAdSlotHtml,
  buildAdsTxtContent,
  countProseWords,
  injectMidArticleAds,
  normalizePublisherId,
  resolvePostAdPolicy,
} from './adsense';

const baseConfig: AdSenseConfig = {
  enabled: true,
  client: 'ca-pub-1234567890123456',
  slot: '1111111111',
  inArticleSlot: '2222222222',
  sidebarSlot: '3333333333',
  showInRail: true,
  midArticle: {
    enabled: true,
    minWordsForOne: 600,
    minWordsForTwo: 1600,
  },
  adsTxtExtra: [],
};

describe('countProseWords', () => {
  test('strips fenced code blocks, MDX imports, and HTML tags', () => {
    const body = `
import Callout from '../../../components/Callout.astro';

# Title Heading

Hello world from **Chirping Astro**.

\`\`\`ts
const ignored = 'one two three four five six seven eight nine ten';
export function foo() { return ignored; }
\`\`\`

<Callout type="info">
  Inside callout text counts.
</Callout>
`;
    // Words: Title, Heading, Hello, world, from, Chirping, Astro., Inside, callout, text, counts. => 11
    expect(countProseWords(body)).toBe(11);
  });

  test('returns 0 for empty or code-only input', () => {
    expect(countProseWords('')).toBe(0);
    expect(countProseWords('```js\nconst a = 1;\n```')).toBe(0);
  });
});

describe('resolvePostAdPolicy', () => {
  test('is disabled in non-prod or when config.enabled is false', () => {
    expect(resolvePostAdPolicy({}, baseConfig, 2000, false)).toEqual({
      enabled: false,
      showEndAd: false,
      midArticleCount: 0,
    });
    expect(resolvePostAdPolicy({}, { ...baseConfig, enabled: false }, 2000, true)).toEqual({
      enabled: false,
      showEndAd: false,
      midArticleCount: 0,
    });
  });

  test('respects per-post ads: false, adPlacement: none, and unlisted default', () => {
    expect(resolvePostAdPolicy({ ads: false }, baseConfig, 2000, true).enabled).toBe(false);
    expect(resolvePostAdPolicy({ adPlacement: 'none' }, baseConfig, 2000, true).enabled).toBe(
      false,
    );
    expect(resolvePostAdPolicy({ unlisted: true }, baseConfig, 2000, true).enabled).toBe(false);
    expect(resolvePostAdPolicy({ unlisted: true, ads: true }, baseConfig, 2000, true)).toEqual({
      enabled: true,
      showEndAd: true,
      midArticleCount: 2,
    });
  });

  test('respects adPlacement: end-only', () => {
    expect(resolvePostAdPolicy({ adPlacement: 'end-only' }, baseConfig, 2000, true)).toEqual({
      enabled: true,
      showEndAd: true,
      midArticleCount: 0,
    });
  });

  test('scales mid-article count by prose word thresholds', () => {
    expect(resolvePostAdPolicy({}, baseConfig, 400, true)).toEqual({
      enabled: true,
      showEndAd: true,
      midArticleCount: 0,
    });
    expect(resolvePostAdPolicy({}, baseConfig, 600, true)).toEqual({
      enabled: true,
      showEndAd: true,
      midArticleCount: 1,
    });
    expect(resolvePostAdPolicy({}, baseConfig, 1600, true)).toEqual({
      enabled: true,
      showEndAd: true,
      midArticleCount: 2,
    });
  });

  test('supports minimal legacy AdSenseConfig without optional fields', () => {
    const legacyConfig: AdSenseConfig = {
      enabled: true,
      client: 'ca-pub-1234567890123456',
      slot: '1111111111',
    };
    expect(resolvePostAdPolicy({}, legacyConfig, 700, true)).toEqual({
      enabled: true,
      showEndAd: true,
      midArticleCount: 1,
    });
    expect(buildAdsTxtContent(legacyConfig)).toBe(
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n',
    );
  });
});

describe('buildAdSlotHtml', () => {
  test('emits fluid in-article attributes and full-width inline style when useInArticleLayout is true', () => {
    const html = buildAdSlotHtml({
      client: 'ca-pub-1234567890123456',
      slot: '2222222222',
      variant: 'in-article',
      label: 'Advertisement',
      regionLabel: 'Sponsored advertisement',
      useInArticleLayout: true,
    });
    expect(html).toContain('style="display:block; width:100%; text-align:center;"');
    expect(html).toContain('data-ad-layout="in-article"');
    expect(html).toContain('data-ad-format="fluid"');
    expect(html).toContain('not-prose');
    expect(html).toContain('Advertisement');
  });

  test('uses auto format with full-width-responsive=true and full-width inline style for display', () => {
    const html = buildAdSlotHtml({
      client: 'ca-pub-1234567890123456',
      slot: '1111111111',
      variant: 'display',
      label: 'Advertisement',
      regionLabel: 'Sponsored advertisement',
    });
    expect(html).toContain('style="display:block; width:100%;"');
    expect(html).toContain('data-ad-format="auto"');
    expect(html).toContain('data-full-width-responsive="true"');
    expect(html).toContain('chirpy-ad-slot--display');
  });

  test('uses auto format with full-width-responsive=false and full-width inline style for sidebar', () => {
    const html = buildAdSlotHtml({
      client: 'ca-pub-1234567890123456',
      slot: '3333333333',
      variant: 'sidebar',
      label: 'Advertisement',
      regionLabel: 'Sponsored advertisement',
    });
    expect(html).toContain('style="display:block; width:100%;"');
    expect(html).toContain('data-full-width-responsive="false"');
    expect(html).toContain('chirpy-ad-slot--sidebar');
  });
});

describe('injectMidArticleAds', () => {
  const adMarkup = '<aside data-adsense-slot data-ad-variant="in-article"></aside>';

  test('injects 1 ad before a middle h2 and never before the first h2', () => {
    const filler = '<p>' + 'word '.repeat(80) + '</p>';
    const html = [
      '<h2 id="s1">Section 1</h2>',
      filler,
      '<h2 id="s2">Section 2</h2>',
      filler,
      '<h2 id="s3">Section 3</h2>',
      filler,
      '<h2 id="s4">Section 4</h2>',
      filler,
    ].join('');

    const out = injectMidArticleAds(html, 1, adMarkup);
    const matches = out.match(/data-adsense-slot/g) ?? [];
    expect(matches.length).toBe(1);
    expect(out.indexOf(adMarkup)).toBeGreaterThan(out.indexOf('<h2 id="s1">'));
  });

  test('injects 2 well-spaced ads for long articles', () => {
    const filler = '<p>' + 'word '.repeat(120) + '</p>';
    const html = [
      '<h2 id="s1">S1</h2>',
      filler,
      '<h2 id="s2">S2</h2>',
      filler,
      '<h2 id="s3">S3</h2>',
      filler,
      '<h2 id="s4">S4</h2>',
      filler,
      '<h2 id="s5">S5</h2>',
      filler,
      '<h2 id="s6">S6</h2>',
      filler,
    ].join('');

    const out = injectMidArticleAds(html, 2, adMarkup);
    const matches = out.match(/data-adsense-slot/g) ?? [];
    expect(matches.length).toBe(2);
  });

  test('skips injection if manual ad already exists, but ignores escaped code mentions', () => {
    const manualHtml =
      '<h2 id="s1">S1</h2><p>text</p><aside data-adsense-slot></aside><h2 id="s2">S2</h2>';
    expect(injectMidArticleAds(manualHtml, 1, adMarkup)).toBe(manualHtml);

    const filler = '<p>' + 'word '.repeat(80) + '</p>';
    const codeMentionHtml = [
      '<h2 id="s1">S1</h2>',
      '<p>Inspect <code>&lt;aside data-adsense-slot&gt;</code> in HTML.</p>',
      filler,
      '<h2 id="s2">S2</h2>',
      filler,
      '<h2 id="s3">S3</h2>',
      filler,
    ].join('');
    expect(injectMidArticleAds(codeMentionHtml, 1, adMarkup)).toContain(adMarkup);
  });

  test('does not inject inside protected blocks and falls back to safe paragraphs', () => {
    const p = '<p>' + 'prose '.repeat(60) + '</p>';
    const html = [
      p,
      '<blockquote><h2 id="inside">Quoted heading</h2><p>Quoted</p></blockquote>',
      p,
      p,
      '<pre><code>const x = 1;</code></pre>',
      p,
    ].join('');

    const out = injectMidArticleAds(html, 1, adMarkup);
    expect(out).toContain(adMarkup);
    // Must not appear inside blockquote or pre
    const adIdx = out.indexOf(adMarkup);
    expect(adIdx > out.indexOf('</blockquote>') || adIdx < out.indexOf('<blockquote>')).toBe(true);
  });
});

describe('ads.txt helpers', () => {
  test('normalizes ca-pub and pub IDs and rejects placeholders', () => {
    expect(normalizePublisherId('ca-pub-1234567890123456')).toBe('pub-1234567890123456');
    expect(normalizePublisherId('pub-1234567890123456')).toBe('pub-1234567890123456');
    expect(normalizePublisherId('ca-pub-xxxxxxxxxxxxxxxx')).toBeNull();
    expect(normalizePublisherId('')).toBeNull();
  });

  test('builds ads.txt when enabled and comment when disabled', () => {
    expect(
      buildAdsTxtContent({ enabled: false, client: 'ca-pub-1234567890123456', adsTxtExtra: [] }),
    ).toBe('# No authorized digital sellers configured (AdSense is disabled).\n');

    expect(
      buildAdsTxtContent({
        enabled: true,
        client: 'ca-pub-1234567890123456',
        adsTxtExtra: ['example.com, 999, RESELLER, abc'],
      }),
    ).toBe(
      'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\nexample.com, 999, RESELLER, abc\n',
    );
  });
});
