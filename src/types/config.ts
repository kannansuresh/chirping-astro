import type { Locale } from '../config';
import type { ImageMetadata } from 'astro';

export type FeaturedImageMode = 'show' | 'hide' | 'list-only' | 'post-only';
export type FeaturedImageDisplay = 'default' | FeaturedImageMode;

export interface SiteConfig {
  title: string;
  description: string;
  author: {
    name: string;
    url?: string;
    avatar?: string | ImageMetadata;
    bio?: string;
  };
  defaultOgImage: string;
  postsPerPage: number;
  isoDates: boolean;
  /**
   * Site-wide default for whether/where posts display their featured image.
   * Accepts a boolean (`true` = `'show'`, `false` = `'hide'`) or an explicit
   * mode (`'show' | 'hide' | 'list-only' | 'post-only'`).
   */
  showFeaturedImages: boolean | FeaturedImageMode;
  boxedArticles: boolean;
  dynamicPostCardHeight: boolean;
  autoOgImage: boolean;
  showPrivacyPolicy: boolean;
  /** Emit optional PNG / Apple Touch / webmanifest favicon links in <head>. */
  pwaIcons?: boolean;
  /** Generate legacy `/tag/*` and `/category/*` redirect pages (e.g. for Hugo migrations). */
  legacyTaxonomyRedirects?: boolean;
  footer: {
    /** Optional full override for the left footer line. Supports {year} and {author}. */
    leftText?: string;
    /** Optional custom text shown before the theme link on the right footer line. */
    rightText?: string;
    /** Whether to show the Privacy Policy link in the footer. */
    showPrivacyPolicy?: boolean;
    /** Whether to show theme credits in the footer right side. */
    showThemeCredits?: boolean;
    /** Theme label text used by the right footer link. */
    themeName: string;
    /** Theme repository URL used by the right footer link. */
    themeUrl: string;
  };
  url: string;
  locales: readonly Locale[];
  defaultLocale: Locale;
  multilingual: boolean;
}

export interface NavItem {
  /** Unique key matching i18n.ts entries (`nav.<key>`). Optional when `label` is provided. */
  key: string;
  /** Optional plain label override (skips i18n lookup). */
  label?: string;
  /** Path WITHOUT leading locale prefix (or full external URL). */
  href: string;
  /** Optional icon name (e.g. "lucide:home"). */
  icon?: string;
}

export interface SocialLink {
  label: string;
  href: string;
  icon: string;
}

export interface GiscusConfig {
  /** Master switch. */
  enabled: boolean;
  /** GitHub repo (e.g. `user/repo`). */
  repo: string;
  /** Repo ID (from giscus.app). */
  repoId: string;
  /** Discussion category. */
  category: string;
  /** Category ID. */
  categoryId: string;
  /** Discussion mapping strategy. */
  mapping: 'pathname' | 'url' | 'title' | 'og:title' | 'specific' | 'number';
  /** Strict matching. */
  strict: '0' | '1';
  /** Enable reactions on the main post. */
  reactionsEnabled: '0' | '1';
  /** Emit metadata events. */
  emitMetadata: '0' | '1';
  /** Comment input position. */
  inputPosition: 'top' | 'bottom';
  /** Lazy load. */
  loading: 'lazy' | 'eager';
}

export interface AnalyticsConfig {
  /** Google Analytics 4 measurement ID (e.g. G-XXXXXXXXXX). */
  googleAnalyticsId?: string;
}

export interface AdSenseMidArticleConfig {
  /** Enable automatic word-count-based mid-article ad injection on posts. Default: `true`. */
  enabled?: boolean;
  /** Minimum code-stripped prose words required to inject 1 mid-article ad. Default: `600`. */
  minWordsForOne?: number;
  /** Minimum code-stripped prose words required to inject 2 mid-article ads. Default: `1600`. */
  minWordsForTwo?: number;
}

export interface AdSenseConfig {
  /** Master switch for Google AdSense. Disabled (`false`) by default. */
  enabled: boolean;
  /** AdSense publisher client ID (e.g. `ca-pub-...`). */
  client: string;
  /** Default responsive display ad slot ID (fallback for all placements). */
  slot: string;
  /** Optional dedicated In-Article ad slot ID (`data-ad-layout="in-article"`). */
  inArticleSlot?: string;
  /** Optional dedicated desktop right-rail ad slot ID for listing/archive pages. */
  sidebarSlot?: string;
  /**
   * Show one subtle sticky ad below the right-hand Panel on listing/archive pages (`xl` screens).
   * Defaults to `true` when `sidebarSlot` is configured, otherwise `false`.
   */
  showInRail?: boolean;
  /** Automatic mid-article injection thresholds (prose words excluding code blocks). */
  midArticle?: AdSenseMidArticleConfig;
  /** Optional extra lines appended to `/ads.txt` (e.g. other authorized sellers). */
  adsTxtExtra?: string[];
}

export interface SupportLink {
  /** Button label (e.g. "Buy me a coffee", "GitHub Sponsors"). */
  label: string;
  /** Full target URL. */
  url: string;
  /** Optional icon name (e.g. "lucide:coffee", "lucide:heart", "simple-icons:kofi"). */
  icon?: string;
}

export interface SupportConfig {
  /** Show the site-wide Support CTA on every post unless opted out (`support: false`). */
  showOnAllPosts: boolean;
  /** Default CTA message when a post sets `support: true` without `supportText`. */
  defaultMessage: string;
  /** Site-wide default support links/providers. */
  links: SupportLink[];
}
