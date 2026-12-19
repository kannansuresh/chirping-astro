import { describe, expect, test } from 'bun:test';
import {
  resolveFeaturedImageMode,
  shouldShowCardHero,
  shouldShowHero,
  shouldShowPostHero,
} from './featured-image';
import { slugify } from './slugify';

describe('slugify', () => {
  test('Latin tags remain unchanged', () => {
    expect(slugify('JavaScript')).toBe('javascript');
  });

  test('Japanese tags work', () => {
    expect(slugify('テスト')).toBe('テスト');
  });

  test('Malayalam tags work', () => {
    expect(slugify('മലയാളം')).toBe('മലയാളം');
  });

  test('Mixed strings work', () => {
    expect(slugify('日本語 テスト')).toBe('日本語-テスト');
  });

  test('Multiple spaces become single hyphen', () => {
    expect(slugify('hello   world')).toBe('hello-world');
  });

  test('Special characters are removed', () => {
    expect(slugify('hello@world!')).toBe('helloworld');
  });

  test('Leading and trailing hyphens are trimmed', () => {
    expect(slugify('  hello  ')).toBe('hello');
  });

  test('Mixed Latin and Unicode', () => {
    expect(slugify('React テスト')).toBe('react-テスト');
  });

  test('Accented characters are preserved', () => {
    expect(slugify('café')).toBe('café');
  });

  test('Empty string after processing returns empty', () => {
    expect(slugify('!!!')).toBe('');
  });
});

describe('featured image visibility resolution', () => {
  const withHero = (
    extra: Partial<{
      featuredImageDisplay: 'default' | 'show' | 'hide' | 'list-only' | 'post-only';
      showFeaturedImage: boolean;
    }> = {},
  ) => ({
    data: {
      heroImage: '/images/hero.jpg',
      ...extra,
    },
  });

  test('returns false for both surfaces when heroImage is missing', () => {
    const post = { data: { featuredImageDisplay: 'show' as const, showFeaturedImage: true } };
    expect(shouldShowCardHero(post, true)).toBe(false);
    expect(shouldShowPostHero(post, true)).toBe(false);
    expect(shouldShowHero(post, true)).toBe(false);
  });

  test('supports boolean and enum SITE.showFeaturedImages defaults', () => {
    const post = withHero();

    expect(resolveFeaturedImageMode(post, true)).toBe('show');
    expect(shouldShowCardHero(post, true)).toBe(true);
    expect(shouldShowPostHero(post, true)).toBe(true);

    expect(resolveFeaturedImageMode(post, false)).toBe('hide');
    expect(shouldShowCardHero(post, false)).toBe(false);
    expect(shouldShowPostHero(post, false)).toBe(false);

    expect(resolveFeaturedImageMode(post, 'list-only')).toBe('list-only');
    expect(shouldShowCardHero(post, 'list-only')).toBe(true);
    expect(shouldShowPostHero(post, 'list-only')).toBe(false);

    expect(resolveFeaturedImageMode(post, 'post-only')).toBe('post-only');
    expect(shouldShowCardHero(post, 'post-only')).toBe(false);
    expect(shouldShowPostHero(post, 'post-only')).toBe(true);
  });

  test('applies featuredImageDisplay modes over site defaults', () => {
    expect(shouldShowCardHero(withHero({ featuredImageDisplay: 'show' }), false)).toBe(true);
    expect(shouldShowPostHero(withHero({ featuredImageDisplay: 'show' }), false)).toBe(true);

    expect(shouldShowCardHero(withHero({ featuredImageDisplay: 'hide' }), true)).toBe(false);
    expect(shouldShowPostHero(withHero({ featuredImageDisplay: 'hide' }), true)).toBe(false);

    expect(shouldShowCardHero(withHero({ featuredImageDisplay: 'list-only' }), false)).toBe(true);
    expect(shouldShowPostHero(withHero({ featuredImageDisplay: 'list-only' }), true)).toBe(false);

    expect(shouldShowCardHero(withHero({ featuredImageDisplay: 'post-only' }), true)).toBe(false);
    expect(shouldShowPostHero(withHero({ featuredImageDisplay: 'post-only' }), false)).toBe(true);
  });

  test('featuredImageDisplay: default falls back to legacy showFeaturedImage then site default', () => {
    expect(
      resolveFeaturedImageMode(
        withHero({ featuredImageDisplay: 'default', showFeaturedImage: false }),
        true,
      ),
    ).toBe('hide');

    expect(
      resolveFeaturedImageMode(withHero({ featuredImageDisplay: 'default' }), 'list-only'),
    ).toBe('list-only');
  });

  test('non-default featuredImageDisplay takes precedence over legacy showFeaturedImage', () => {
    const post = withHero({ featuredImageDisplay: 'post-only', showFeaturedImage: false });
    expect(resolveFeaturedImageMode(post, true)).toBe('post-only');
    expect(shouldShowCardHero(post, true)).toBe(false);
    expect(shouldShowPostHero(post, true)).toBe(true);
  });
});
