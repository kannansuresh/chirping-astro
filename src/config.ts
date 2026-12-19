import process from 'node:process';
import avatarImg from './assets/images/site/avatar.svg';
import ogDefaultImg from './assets/images/site/og-default.svg';
import type {
  AdSenseConfig,
  AnalyticsConfig,
  GiscusConfig,
  NavItem,
  SiteConfig,
  SocialLink,
  SupportConfig,
  SupportLink,
} from './types/config';

/**
 * Global site + theme configuration.
 * Edit values here to rebrand the theme. All values are typed and consumed
 * across layouts, components, RSS, sitemap, and SEO.
 */

// Export imported site images for use in components
export const SITE_IMAGES = {
  avatar: avatarImg,
  ogDefault: ogDefaultImg,
} as const;

export const locales = ['en', 'fr'] as const;
export type Locale = (typeof locales)[number];

/**
 * Author + social handles. Filled in from env vars (see `.env.example`)
 * so identifiers never need to be hard-coded into source.
 *
 * Leave any handle as an empty string to drop it from the sidebar
 * automatically — the entry won't render and no broken `your-handle`
 * URL is exposed.
 */
const GITHUB_HANDLE = import.meta.env.PUBLIC_GITHUB_HANDLE ?? '';
const GITHUB_REPO = import.meta.env.PUBLIC_GITHUB_REPO ?? 'chirping-astro';
const TWITTER_HANDLE = import.meta.env.PUBLIC_TWITTER_HANDLE ?? '';
const LINKEDIN_HANDLE = import.meta.env.PUBLIC_LINKEDIN_HANDLE ?? '';
const CONTACT_EMAIL = import.meta.env.PUBLIC_CONTACT_EMAIL ?? '';
const THEME_REPO_URL = 'https://github.com/kannansuresh/chirping-astro';

/**
 * Public GitHub coordinates of the deployed source. Useful for custom links
 * and integrations that need a repository URL. When
 * `PUBLIC_GITHUB_HANDLE` is unset, `url` falls back to a safe default so
 * generated links never point at a 404.
 */
export const REPO = {
  handle: GITHUB_HANDLE,
  name: GITHUB_REPO,
  url: GITHUB_HANDLE ? `https://github.com/${GITHUB_HANDLE}/${GITHUB_REPO}` : 'https://github.com',
} as const;

export const SITE: SiteConfig = {
  // ==========================================
  // ✅ SAFE TO EDIT (Content & Presentation)
  // ==========================================

  /** Default site title used as homepage <title> and meta. */
  title: 'Chirping Astro',
  /** Site tagline / description. */
  description:
    'A modern, multilingual Astro v7 theme inspired by Chirpy — built with Tailwind v4, daisyUI, MDX, Pagefind, and Giscus.',
  /** Author/handle shown in footer + meta. */
  author: {
    name: 'Chirping Astro',
    url: GITHUB_HANDLE ? `https://github.com/${GITHUB_HANDLE}` : undefined,
    avatar: avatarImg,
    bio: 'A text-focused Astro v7 theme.',
  },
  /** Default OG image. */
  defaultOgImage: ogDefaultImg.src,
  /** Number of posts per page on listings. */
  postsPerPage: 8,
  /** Display ISO 8601 date format if true, otherwise locale-aware. */
  isoDates: false,
  /**
   * Site-wide default for whether/where posts display their featured image.
   * Accepts `boolean` (`true` = `'show'`, `false` = `'hide'`) or
   * `'show' | 'hide' | 'list-only' | 'post-only'`.
   */
  showFeaturedImages: true,
  /** Wrap the article body of posts and pages in a bordered, card-like container. */
  boxedArticles: false,
  /** Allow listing cards to grow when title/description content is longer. */
  dynamicPostCardHeight: false,
  /** Automatically generate Open Graph images for posts that don't have a `heroImage`. */
  autoOgImage: true,
  /** Show a link to the Privacy Policy page in the footer. */
  showPrivacyPolicy: true,
  /** Emit PNG / Apple Touch / webmanifest favicon links in <head>. */
  pwaIcons: false,
  /** Generate legacy `/tag/*` and `/category/*` redirect pages (e.g. for Hugo migrations). */
  legacyTaxonomyRedirects: false,
  /** Footer text/link controls. */
  footer: {
    /**
     * Optional full override for the left footer line. Supports {year} and {author}.
     * Default when undefined: "© {year} {author}. All rights reserved." (+ Privacy Policy link if enabled).
     */
    leftText: undefined,
    /**
     * Optional custom text before the theme link on the right footer line.
     * Default when undefined: "Powered by Astro · Theme <themeName>".
     */
    rightText: undefined,
    /** Whether to show the Privacy Policy link in the footer. */
    showPrivacyPolicy: true,
    /** Whether to show theme credits in the footer right side. Theme <themeName> */
    showThemeCredits: true,
    /** Label for the theme repository link in the right footer line. */
    themeName: 'Chirping Astro',
    /** Default upstream theme repository. */
    themeUrl: THEME_REPO_URL,
  },

  // ==========================================
  // ❗ CAN BREAK THINGS (EDIT WITH CAUTION)
  // ==========================================

  /** Public URL of the deployed site, no trailing slash. Breaks SEO/RSS if incorrect. */
  // `||` (not `??`) so an explicitly empty `SITE_URL=` in `.env` also
  // falls back to the default. Astro requires `site` to be a valid URL.
  url: process.env.SITE_URL || 'https://chirping-astro.example.com',
  /** Supported locales. Changing this requires adding/removing locale folders, content, and i18n entries. */
  locales: locales,
  /** Default locale. Changing this is a breaking, atomic, multi-file operation. */
  defaultLocale: 'en',
  /** Show the language switcher and link to translated pages. */
  multilingual: true,
};

export const NAV: readonly NavItem[] = [
  { key: 'home', href: '/', icon: 'lucide:home' },
  { key: 'categories', href: '/categories', icon: 'lucide:layers' },
  { key: 'tags', href: '/tags', icon: 'lucide:tag' },
  { key: 'archives', href: '/archives', icon: 'lucide:archive' },
  { key: 'about', href: '/about', icon: 'lucide:info' },
] as const;

/**
 * SOCIALS is built from the env-driven handles above so users only edit
 * one place (`.env` or the constants at the top of this file). Empty
 * handles are filtered out automatically — the icon simply won't appear
 * in the sidebar. RSS is always present.
 *
 * Need a social network the theme doesn't ship with? Just append a
 * literal entry below — the type is `SocialLink`.
 */
export const SOCIALS: readonly SocialLink[] = [
  GITHUB_HANDLE && {
    label: 'GitHub',
    href: `https://github.com/${GITHUB_HANDLE}`,
    icon: 'simple-icons:github',
  },
  TWITTER_HANDLE && {
    label: 'Twitter',
    href: `https://x.com/${TWITTER_HANDLE}`,
    icon: 'simple-icons:x',
  },
  LINKEDIN_HANDLE && {
    label: 'LinkedIn',
    href: `https://www.linkedin.com/in/${LINKEDIN_HANDLE}`,
    icon: 'simple-icons:linkedin',
  },
  CONTACT_EMAIL && {
    label: 'Email',
    href: `mailto:${CONTACT_EMAIL}`,
    icon: 'lucide:mail',
  },
  { label: 'RSS', href: '/rss.xml', icon: 'lucide:rss' },
].filter(Boolean) as SocialLink[];

/**
 * Giscus comments. Set `enabled: false` to globally disable. Individual
 * posts may opt out via frontmatter `comments: false`.
 *
 * Generate values at https://giscus.app and either set them here or
 * (recommended) provide them via PUBLIC_GISCUS_* env vars at build time.
 */
export const GISCUS: GiscusConfig = {
  enabled: (import.meta.env.PUBLIC_GISCUS_ENABLED ?? 'false') === 'true',
  repo: import.meta.env.PUBLIC_GISCUS_REPO ?? '',
  repoId: import.meta.env.PUBLIC_GISCUS_REPO_ID ?? '',
  category: import.meta.env.PUBLIC_GISCUS_CATEGORY ?? 'Announcements',
  categoryId: import.meta.env.PUBLIC_GISCUS_CATEGORY_ID ?? '',
  mapping: 'pathname',
  strict: '0',
  reactionsEnabled: '1',
  emitMetadata: '0',
  inputPosition: 'bottom',
  loading: 'lazy',
};

/**
 * Optional Google Analytics 4 measurement ID (`PUBLIC_GA_ID`).
 * Loaded only in production builds when set.
 */
export const ANALYTICS: AnalyticsConfig = {
  googleAnalyticsId: import.meta.env.PUBLIC_GA_ID || undefined,
};

/**
 * Optional Google AdSense integration. Disabled by default (`enabled: false`).
 *
 * Uses granular, code-controlled placements (mid-article based on prose word count,
 * end-of-post before comments, and optional desktop right-rail on listing pages)
 * rather than unpredictable Auto Ads.
 */
const adsenseSidebarSlot = import.meta.env.PUBLIC_ADSENSE_SIDEBAR_SLOT?.trim() || undefined;
const adsenseAdsTxtExtra = (import.meta.env.PUBLIC_ADSENSE_ADS_TXT_EXTRA ?? '')
  .split(/[\n;]+/)
  .map((line) => line.trim())
  .filter(Boolean);

export const ADSENSE: AdSenseConfig = {
  enabled: (import.meta.env.PUBLIC_ADSENSE_ENABLED ?? 'false') === 'true',
  client: (import.meta.env.PUBLIC_ADSENSE_CLIENT ?? '').trim(),
  slot: (import.meta.env.PUBLIC_ADSENSE_SLOT ?? '').trim(),
  inArticleSlot: import.meta.env.PUBLIC_ADSENSE_IN_ARTICLE_SLOT?.trim() || undefined,
  sidebarSlot: adsenseSidebarSlot,
  showInRail:
    (import.meta.env.PUBLIC_ADSENSE_SHOW_IN_RAIL ?? (adsenseSidebarSlot ? 'true' : 'false')) ===
    'true',
  midArticle: {
    enabled: (import.meta.env.PUBLIC_ADSENSE_MID_ARTICLE ?? 'true') === 'true',
    minWordsForOne: 600,
    minWordsForTwo: 1600,
  },
  adsTxtExtra: adsenseAdsTxtExtra,
};

/**
 * Build default Support CTA links from env vars (or edit `SUPPORT.links`
 * directly below for full control over labels, icons, and order).
 */
function parseEnvSupportLinks(): SupportLink[] {
  const raw = import.meta.env.PUBLIC_SUPPORT_LINKS;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is SupportLink =>
          Boolean(item && typeof item.label === 'string' && typeof item.url === 'string'),
        );
      }
    } catch {
      /* ignore malformed JSON */
    }
  }

  const out: SupportLink[] = [];
  const buyCoffeeHandle = import.meta.env.PUBLIC_BUYCOFFEE_HANDLE?.trim();
  const kofiHandle = import.meta.env.PUBLIC_KOFI_HANDLE?.trim();
  const ghSponsorsHandle = import.meta.env.PUBLIC_GITHUB_SPONSORS_HANDLE?.trim();
  const customUrl = import.meta.env.PUBLIC_SUPPORT_URL?.trim();

  if (buyCoffeeHandle) {
    out.push({
      label: 'Buy me a coffee',
      url: `https://www.buymeacoffee.com/${buyCoffeeHandle}`,
      icon: 'lucide:coffee',
    });
  }
  if (kofiHandle) {
    out.push({
      label: 'Support on Ko-fi',
      url: `https://ko-fi.com/${kofiHandle}`,
      icon: 'simple-icons:kofi',
    });
  }
  if (ghSponsorsHandle) {
    out.push({
      label: 'GitHub Sponsors',
      url: `https://github.com/sponsors/${ghSponsorsHandle}`,
      icon: 'lucide:heart',
    });
  }
  if (customUrl) {
    out.push({
      label: import.meta.env.PUBLIC_SUPPORT_LABEL?.trim() || 'Support my work',
      url: customUrl,
      icon: 'lucide:heart',
    });
  }
  return out;
}

/**
 * Multi-provider Support / Tip CTA. Off by default unless a post sets
 * `support: true` (or `buycoffee: true`), or `showOnAllPosts` is enabled.
 */
export const SUPPORT: SupportConfig = {
  showOnAllPosts: (import.meta.env.PUBLIC_SUPPORT_SHOW_ALL ?? 'false') === 'true',
  defaultMessage:
    import.meta.env.PUBLIC_SUPPORT_MESSAGE || 'If you like my work, consider supporting it.',
  links: parseEnvSupportLinks(),
};

/**
 * Pagefind runtime settings. The index itself is generated by `bun run pagefind`
 * after `astro build` and written to `dist/_pagefind/`.
 */
export const PAGEFIND = {
  /** Public path where the Pagefind bundle is served. */
  bundlePath: '/_pagefind/',
  /** Number of results to render per locale. */
  pageSize: 10,
} as const;
