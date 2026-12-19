/**
 * Content Collections (Astro v7 loader API).
 *
 * Folder convention: `src/content/<collection>/<locale>/**`
 *  - posts/en/**  -> EN posts
 *  - posts/fr/**  -> FR posts
 *  - pages/en/**  -> EN static pages (about, etc.)
 *  - pages/fr/**  -> FR static pages
 *
 * The locale is derived from the file path so authors do not need to set it
 * manually (but they may override it in frontmatter).
 */

import { glob } from 'astro/loaders';
import { defineCollection, type SchemaContext } from 'astro:content';
import { z } from 'astro/zod';

import { SITE } from './config';

const localeEnum = z.enum(SITE.locales as unknown as [string, ...string[]]);

/**
 * Build the post / page frontmatter schema.
 *
 * `heroImage` accepts THREE shapes:
 *   1. An imported asset via `image()` — a path RELATIVE TO THE
 *      MARKDOWN FILE pointing into `src/assets/...`. Astro resolves
 *      it through its image pipeline (WebP, responsive `srcset`,
 *      width/height inferred). This is the recommended option.
 *   2. A public path (e.g. `/images/foo.jpg`) — copied as-is, NOT
 *      optimized.
 *   3. An external URL (https://…) — optimized at build if the host
 *      is allow-listed in `image.remotePatterns` in `astro.config.mjs`.
 */
const baseFrontmatter = ({ image }: SchemaContext) =>
  z.object({
    title: z.string().min(1).max(140),
    description: z.string().min(1).max(280),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    categories: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    heroImage: z.union([image(), z.string()]).optional(),
    /** Optional alt-text for the hero/featured image. */
    heroImageAlt: z.string().optional(),
    /**
     * Controls where a post's `heroImage` is visually displayed:
     *  - `'default'`: inherit `SITE.showFeaturedImages`
     *  - `'show'`: show on listing cards and post page
     *  - `'hide'`: hide on listing cards and post page
     *  - `'list-only'`: show on listing cards / `<PostEmbed>` only
     *  - `'post-only'`: show on post page only
     */
    featuredImageDisplay: z.enum(['default', 'show', 'hide', 'list-only', 'post-only']).optional(),
    /** Legacy per-post boolean override of `SITE.showFeaturedImages` (prefer `featuredImageDisplay`). */
    showFeaturedImage: z.boolean().optional(),
    /** Per-post override of SITE.dynamicPostCardHeight on listing cards. */
    dynamicPostCardHeight: z.boolean().optional(),
    /** Opt in/out of the Support CTA on this post (defaults to SUPPORT.showOnAllPosts). */
    support: z.boolean().optional(),
    /** Custom Support CTA message for this post. */
    supportText: z.string().optional(),
    /** Per-post/project support links (overrides site-wide SUPPORT.links). */
    supportLinks: z
      .array(
        z.object({
          label: z.string().min(1),
          url: z.url(),
          icon: z.string().optional(),
        }),
      )
      .optional(),
    /** Backward-compatible aliases for `support` / `supportText`. */
    buycoffee: z.boolean().optional(),
    buycoffeetext: z.string().optional(),
    canonicalURL: z.url().optional(),
    comments: z.boolean().optional(),
    /**
     * Per-post/page toggle for Google AdSense.
     * Defaults to `false` on `unlisted: true` posts unless explicitly set to `true`.
     */
    ads: z.boolean().optional(),
    /**
     * Fine-grained per-post ad placement mode:
     *  - `'auto'` (default): word-count mid-article injection + end-of-post slot
     *  - `'end-only'`: end-of-post slot only (no mid-article injection)
     *  - `'none'`: disable all ads on this post
     */
    adPlacement: z.enum(['auto', 'end-only', 'none']).optional(),
    toc: z.boolean().default(true),
    /** Pin to top of listings. */
    pinned: z.boolean().default(false),
    /**
     * Opt in to LaTeX math rendering (KaTeX). When `true`, the layout
     * loads `katex.min.css` only on this page so the stylesheet stays
     * off posts/pages that don't use math.
     */
    math: z.boolean().default(false),
    /**
     * Opt in to Mermaid diagram rendering. When `true`, the layout
     * loads the Mermaid client library and initializes diagrams.
     * Defaults to `false` to keep the heavy Mermaid library off posts/pages
     * that don't use it.
     */
    mermaid: z.boolean().default(false),
    /** Optional locale override; otherwise inferred from path. */
    lang: localeEnum.optional(),
    /**
     * Maps translated variants together. Posts that share a translationKey
     * across locales are considered translations of each other and the
     * language switcher will jump between them on the same article.
     *
     * If omitted, falls back to the file slug (relative to the locale folder).
     */
    translationKey: z.string().optional(),
    /**
     * Unlisted posts/pages are NOT shown in any listing (home, archives,
     * tags, categories, RSS, sitemap) but remain accessible to anyone who
     * knows the direct URL.
     *
     * Use `unlistedHideFromSeo: true` (the default when `unlisted: true`)
     * to also emit `<meta name="robots" content="noindex, nofollow">` so
     * search engines won't index or follow links on the page.
     */
    unlisted: z.boolean().default(false),
    /**
     * When `true`, adds `<meta name="robots" content="noindex, nofollow">`
     * to the page. Defaults to `true` whenever `unlisted: true`; can be
     * set independently to hide a listed post from search engines, or to
     * keep an unlisted post indexable (e.g. for sharing via a canonical URL
     * you control).
     */
    unlistedHideFromSeo: z.boolean().optional(),
  });

export type PostFrontmatter = z.infer<ReturnType<typeof baseFrontmatter>>;

const posts = defineCollection({
  loader: glob({
    pattern: '**/*.{md,mdx}',
    base: './src/content/posts',
  }),
  schema: baseFrontmatter,
});

const pages = defineCollection({
  loader: glob({
    pattern: '**/*.{md,mdx}',
    base: './src/content/pages',
  }),
  schema: (ctx) =>
    baseFrontmatter(ctx)
      .partial({ pubDate: true })
      .extend({
        /** Pages don't paginate or appear in archives. */
        showInNav: z.boolean().default(false),
        /** Optional sidebar label override (defaults to page title). */
        navLabel: z.string().optional(),
        /** Optional sidebar icon name (defaults to `lucide:file-text`). */
        navIcon: z.string().optional(),
        /** Optional sort order for auto-added nav pages (ascending, default 100). */
        navOrder: z.number().optional(),
      }),
});

export const collections = { posts, pages };
