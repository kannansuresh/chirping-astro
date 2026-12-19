import type { FeaturedImageDisplay, FeaturedImageMode, SiteConfig } from '../types/config';

export interface FeaturedImagePostLike {
  data: {
    heroImage?: unknown;
    featuredImageDisplay?: FeaturedImageDisplay;
    showFeaturedImage?: boolean;
  };
}

function normalizeSiteFeaturedDefault(
  setting: SiteConfig['showFeaturedImages'],
): FeaturedImageMode {
  if (setting === true) return 'show';
  if (setting === false) return 'hide';
  return setting;
}

/**
 * Resolve the effective featured image display mode for a post:
 *  1. `post.data.featuredImageDisplay` (when set and !== `'default'`)
 *  2. Legacy `post.data.showFeaturedImage` boolean (`true` -> `'show'`, `false` -> `'hide'`)
 *  3. Site-wide `SITE.showFeaturedImages` (`true` -> `'show'`, `false` -> `'hide'`, or mode)
 */
export function resolveFeaturedImageMode(
  post: FeaturedImagePostLike,
  siteDefault: SiteConfig['showFeaturedImages'] = true,
): FeaturedImageMode {
  const display = post.data.featuredImageDisplay;
  if (display && display !== 'default') return display;
  if (typeof post.data.showFeaturedImage === 'boolean') {
    return post.data.showFeaturedImage ? 'show' : 'hide';
  }
  return normalizeSiteFeaturedDefault(siteDefault);
}

/**
 * Whether a post should display its featured image thumbnail on listing cards
 * and inline `<PostEmbed>` cards. Returns `false` when `heroImage` is missing.
 */
export function shouldShowCardHero(
  post: FeaturedImagePostLike,
  siteDefault: SiteConfig['showFeaturedImages'] = true,
): boolean {
  if (!post.data.heroImage) return false;
  const mode = resolveFeaturedImageMode(post, siteDefault);
  return mode === 'show' || mode === 'list-only';
}

/**
 * Whether a post should display its featured hero banner on the post page.
 * Returns `false` when `heroImage` is missing.
 */
export function shouldShowPostHero(
  post: FeaturedImagePostLike,
  siteDefault: SiteConfig['showFeaturedImages'] = true,
): boolean {
  if (!post.data.heroImage) return false;
  const mode = resolveFeaturedImageMode(post, siteDefault);
  return mode === 'show' || mode === 'post-only';
}

/**
 * Backward-compatible alias for `shouldShowPostHero()`.
 * Prefer `shouldShowCardHero()` or `shouldShowPostHero()` for explicit surface control.
 */
export function shouldShowHero(
  post: FeaturedImagePostLike,
  siteDefault: SiteConfig['showFeaturedImages'] = true,
): boolean {
  return shouldShowPostHero(post, siteDefault);
}
