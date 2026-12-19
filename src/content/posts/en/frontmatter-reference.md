---
title: 'Frontmatter reference: every field this theme understands'
description: 'A complete reference for the post and page frontmatter schema — required and optional fields, defaults, validation rules, and what each one actually does.'
pubDate: 2026-04-29
updatedDate: 2026-12-17
tags: [authoring, frontmatter, schema, reference]
categories: [Reference]
translationKey: frontmatter-reference
toc: true
---

This theme uses **Astro Content Collections** with a strict
[Zod](https://zod.dev) schema. Every post and page is type-checked at
build time, so a missing required field or a typo in `pubDate` fails
loudly instead of silently breaking the site.

The full schema lives in [src/content.config.ts](src/content.config.ts).
Here is what each field does, when you need it, and what it defaults to.

## Required fields

| Field         | Type   | Notes                                                |
| ------------- | ------ | ---------------------------------------------------- |
| `title`       | string | 1–140 characters. Used as `<title>`, OG title, H1.   |
| `description` | string | 1–280 characters. Used as meta description, OG, RSS. |
| `pubDate`     | date   | Coerced from any ISO-parseable string.               |

For pages (`src/content/pages/**`), `pubDate` is **optional** — pages
are not paginated or archived.

## Optional fields, in plain English

### `updatedDate`

```yaml
updatedDate: 2026-05-12
```

Set this whenever you make a meaningful edit. It controls the "Updated"
line in the post header, the RSS `<updated>` tag, the OG
`article:modified_time` meta and the sitemap entry.

### `tags` and `categories`

```yaml
tags: [typescript, astro, accessibility]
categories: [Tutorials]
```

Both default to `[]`. Tags drive the `/tags/...` index. Categories drive
`/categories/...`. Both appear on the **right-hand panel** when ranked
high enough in the "Trending tags" widget. There is no enforced
case-style — pick a convention and stick to it.

### `draft`

```yaml
draft: true
```

Default `false`. When `true`, the post is included in dev mode (so you
can see it while writing) but **excluded** from production builds, the
sitemap and the RSS feed.

### `unlisted` and `unlistedHideFromSeo`

```yaml
unlisted: true
```

Default `false`. When `true`, the post is **built and deployed** (its
URL works) but hidden from every listing surface: home page, archives,
tags, categories, RSS, and sitemap. Use this to share a post by direct
link without surfacing it in navigation.

```yaml
unlistedHideFromSeo: false
```

Controls the `<meta name="robots" content="noindex, nofollow">` tag
independently. Defaults to `true` when `unlisted: true`. Set to `false`
to keep an unlisted post indexable by search engines, or set to `true`
on a listed post to hide it from search engines without removing it from
listings.

See the [Unlisted posts guide](/posts/unlisted-posts) for the full
picture and a live demo.

### `heroImage` and `heroImageAlt`

```yaml
heroImage: ../../../assets/images/posts/featured-images-and-media/coastline.jpg
heroImageAlt: 'A long exposure of waves crashing on a rocky coastline'
```

Three shapes are accepted:

- A path **relative to the markdown file** pointing into
  `src/assets/images/posts/<post-identifier>/` — resolved through Astro's
  `image()` helper, fully
  optimized (WebP + responsive `srcset`). Recommended.
- A `/public/...` absolute path — served as-is, no optimization.
- An external `https://...` URL — optimized at build if the host is
  allow-listed in `image.remotePatterns` (see [`astro.config.mjs`](astro.config.mjs)).

The image is used both as the card thumbnail on listings and as the
hero on the post page. `heroImageAlt` becomes the `alt` attribute —
please always set it.

The companion post [Featured images & media](/posts/featured-images-and-media)
goes deeper into image authoring.

### `featuredImageDisplay`

```yaml
featuredImageDisplay: 'list-only'
```

Controls where `heroImage` is visually rendered (Open Graph `og:image`
still uses `heroImage` whenever it is set):

- `'default'` (or omitted): inherits `SITE.showFeaturedImages` from
  [src/config.ts](src/config.ts) (which accepts `boolean` or `'show' | 'hide' | 'list-only' | 'post-only'`).
- `'show'`: show on both listing cards and the post page hero.
- `'hide'`: hide on both listing cards and the post page hero.
- `'list-only'`: show on listing cards and `<PostEmbed />`, hide inside the article.
- `'post-only'`: hide on listing cards, show inside the article.

Prefer `featuredImageDisplay` over `showFeaturedImage`—especially in
visual frontmatter editors that omit `false` boolean keys. See the
[interactive featured image visibility playground](/posts/featured-image-display-playground)
to preview all combinations live.

### `showFeaturedImage`

```yaml
showFeaturedImage: false
```

Legacy per-post boolean override of `SITE.showFeaturedImages` (`true` →
`'show'`, `false` → `'hide'`). Checked only when `featuredImageDisplay`
is omitted or `'default'`.

For listing-card sizing behavior (fixed vs dynamic height), use
`SITE.dynamicPostCardHeight` in [src/config.ts](src/config.ts) for the
site default, or set `dynamicPostCardHeight` in frontmatter to override
it per post.

### `dynamicPostCardHeight`

```yaml
dynamicPostCardHeight: true
```

Optional per-post override of `SITE.dynamicPostCardHeight`. This only
affects how the post's card behaves on horizontal listing views:

- `true`: this post's listing card can grow (dynamic height).
- `false`: this post's listing card keeps fixed Chirpy-style height.
- omitted: falls back to the site-level `SITE.dynamicPostCardHeight`.

### `support`, `supportText`, and `supportLinks`

```yaml
support: true
supportText: 'Enjoyed this guide? Support ongoing maintenance.'
supportLinks:
  - label: 'GitHub Sponsors'
    url: 'https://github.com/sponsors/kannansuresh'
    icon: 'lucide:heart'
  - label: 'Buy me a coffee'
    url: 'https://www.buymeacoffee.com/your-handle'
    icon: 'lucide:coffee'
```

Controls the multi-provider `<SupportCTA />` banner rendered at the
bottom of posts:

- `support`: per-post opt-in (`true`) or opt-out (`false`). Falls back
  to `SUPPORT.showOnAllPosts` in [src/config.ts](src/config.ts).
- `supportText`: overrides `SUPPORT.defaultMessage` for this post.
- `supportLinks`: overrides `SUPPORT.links` with per-post or
  per-project buttons (`{ label, url, icon? }`). Setting a non-empty
  `supportLinks` array also enables the banner unless `support: false`.
- `buycoffee` / `buycoffeetext`: backward-compatible aliases for
  `support` and `supportText`.

See the
[Support CTAs, Analytics & AdSense guide](/posts/support-analytics-and-adsense)
for `.env` and `src/config.ts` configuration.

### `canonicalURL`

```yaml
canonicalURL: https://example.com/canonical/path/
```

Optional override for the `<link rel="canonical">` tag. Useful when
republishing a post that already lives elsewhere.

### `comments`

```yaml
comments: false
```

Per-post toggle for Giscus. If omitted, comments follow the site-wide
`GISCUS.enabled` setting. Set explicitly to `false` to silence comments
on a single post (e.g. on this very reference page).

### `ads` and `adPlacement`

```yaml
ads: false
adPlacement: 'end-only'
```

Per-post controls for Google AdSense (when `ADSENSE.enabled` is `true`):

- `ads`: set `false` to disable all ads (and omit `adsbygoogle.js`) on this post. `unlisted: true` posts default to `false` unless `ads: true` is set.
- `adPlacement`: `'auto'` (default, word-count mid-article injection + end-of-post slot), `'end-only'` (skip mid-article injection), or `'none'` (disable all ads on this post).

See the [AdSense setup guide](/posts/adsense-setup-guide) for full configuration details.

### `toc`

```yaml
toc: false
```

Defaults to `true`. The right-hand sticky table of contents is built
from your H2–H4 headings with scroll-spy. Some posts (a photo essay,
a short announcement) read better without one — set `toc: false`.

### `pinned`

```yaml
pinned: true
```

Pinned posts always sort to the top of listings and the home page,
above newer posts. Use sparingly.

### `math`

```yaml
math: true
```

Opt the post into KaTeX rendering. The stylesheet (`katex.min.css`,
~29 kB) is **only** loaded on pages that set this flag. See the
[LaTeX math post](/posts/latex-math-with-katex) for full syntax.

### `lang`

```yaml
lang: en
```

Locale override. The theme normally **infers** locale from the file
path (`posts/en/...` → `en`, `posts/fr/...` → `fr`), so you should
rarely need this.

### `translationKey`

```yaml
translationKey: welcome
```

The bridge between EN and FR variants of the same article. Two posts
that share a `translationKey` are considered translations of each
other; the language switcher uses this to land you on the equivalent
article instead of bouncing to the locale home page. If omitted, the
theme falls back to the file slug. The
[i18n post](/posts/i18n-bilingual-content) shows the full picture.

## Pages-only fields: `showInNav`, `navLabel`, `navIcon`, `navOrder`

Pages (`src/content/pages/**`) accept everything posts do (with
`pubDate` made optional) and are routed automatically at `/<slug>/` (or
`/<locale>/<slug>/`) by
[`src/pages/[...locale]/[page].astro`](src/pages/[...locale]/[page].astro).
Four optional fields control automatic sidebar navigation:

```yaml
showInNav: true
navLabel: 'Uses'
navIcon: 'lucide:laptop'
navOrder: 50
```

- `showInNav`: defaults to `false`. When `true`, `Sidebar.astro` appends
  the page to the sidebar navigation automatically (unless the route
  already exists in `NAV`).
- `navLabel`: optional shorter sidebar label (defaults to `title`).
- `navIcon`: optional Iconify icon name (defaults to `lucide:file-text`).
- `navOrder`: ascending sort order after static `NAV` items (defaults to
  `100`; ties sort alphabetically by `title`).

To hide a utility page from search engines, set `unlistedHideFromSeo: true`
(or `unlisted: true`, which defaults `unlistedHideFromSeo` to `true`) —
the dynamic page route passes that flag to `<PageLayout noindex={...} />`
to emit `<meta name="robots" content="noindex, nofollow">`.

See
[Dynamic pages, PostEmbed, redirects, and custom CSS](/posts/custom-pages-embeds-and-redirects)
for full examples.

## A complete example

```yaml title="src/content/posts/en/example.md" frame="code"
---
title: A complete example
description: Demonstrates every field in one place.
pubDate: 2026-05-01
updatedDate: 2026-05-03
tags: [example, reference]
categories: [Reference]
draft: false
unlisted: false
heroImage: ../../../assets/images/posts/featured-images-and-media/coastline.jpg
heroImageAlt: A long exposure of a rocky coastline
showFeaturedImage: true
canonicalURL: https://example.com/example/
comments: true
toc: true
pinned: false
math: false
translationKey: example
---
```

## Validation errors you might hit

| Error                             | What it means                                                               |
| --------------------------------- | --------------------------------------------------------------------------- |
| `pubDate: Required`               | You forgot `pubDate` (or misspelled it).                                    |
| `description: Too long (max 280)` | Your description exceeds 280 characters.                                    |
| `heroImage: Invalid URL`          | (Only fires for external URLs that fail Zod's URL parse.)                   |
| `Cannot find module '...'`        | An MDX import path is wrong — check the relative path to `src/components/`. |

Comments are intentionally turned **off** for this post via
`comments: false` — it is a reference, not a discussion.
