<!-- markdownlint-disable MD024 -->

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.1] - 2026-12-15

### Fixed

- **MDX Compilation with Custom Sätteri Plugins**: Resolved `mdxjs-rs:raw-html` compilation errors when using `alert`, `ashtml`, or `mermaid` fenced code blocks inside `.mdx` files.
  - Updated `satteri-alert`, `satteri-ashtml`, and `satteri-mermaid` mdast plugins to emit `{ raw, mdxExpressions: false }` instead of raw `{ type: 'html', value }` nodes so Sätteri parses generated HTML into JSX elements while keeping literal `{...}` braces intact.
  - Added unit tests in `src/plugins/satteri-plugins.test.ts` covering `.md` and `.mdx` rendering for all three plugins.

### Changed

- **Astro & Integrations Upgrade**: Upgraded core framework and official integrations using Bun:
  - `astro` bumped to `^7.5.1`
  - `@astrojs/mdx` bumped to `^8.2.0`
  - `@astrojs/sitemap` bumped to `^3.7.8`
  - `@astrojs/markdown-satteri` bumped to `^0.5.0`
- **Performance & Tooling Updates**:
  - Reduced page navigation lag by optimizing view transitions.
  - Updated `mermaid` (`^12.0.0`), `astro-expressive-code` (`^0.44.4`), and dev/lint dependencies.

---

## [1.2.0] - 2026-07-14

### Added

- **Native Mermaid Diagram Support**: Added built-in support for rendering Mermaid diagrams via the `mermaid: true` frontmatter flag.
  - Implemented a custom `satteri-mermaid` mdast plugin to safely intercept and parse Mermaid fenced code blocks.
  - Dynamically injected client-side island (`Mermaid.astro`) handles rendering, responsive resizing, and reacts instantly to site theme changes (Dark/Light mode).
  - Ensured zero-JS footprint for pages without the `mermaid: true` flag by bundling the library natively via Vite.
  - Implemented view transition rendering locks and unique SVG ID assignment to prevent client-side double-render collisions.

### Changed

- **Sätteri Pipeline Modernization**: Completed the migration of all internal markdown plugins to native Sätteri naming conventions.
  - Renamed `remark-alert` to `satteri-alert`.
  - Renamed `remark-ashtml` to `satteri-ashtml`.
  - Renamed `rehype-base-links` to `satteri-base-links`.
  - Updated `astro.config.mjs` to reflect the modernized Sätteri Markdown pipeline imports.
- Updated `AGENTS.md` and `README.md` to document the new `mermaid: true` frontmatter configuration and authoring steps.

---

## [1.1.1] - 2026-07-13

### Added

- Added `minimumReleaseAge` to `bunfig.toml` to prevent supply chain attacks.

- Added `rehype-base-links` (now `satteri-base-links`) plugin to prefix absolute URLs in Markdown with `BASE_PATH`.

### Fixed

- Auto-detect `SITE_URL` and `BASE_PATH` in GitHub Actions and updated documentation.
- Skip generating Satori OG images for posts that already specify a custom `heroImage`, optimizing build times.

---

## [1.1.0] - 2026-07-02

### Changed

- **Astro v7 Upgrade**: Upgraded core framework to Astro v7.x (`^7.0.5`), including major updates for official integrations:
  - `@astrojs/mdx` upgraded to `^7.0.1`
  - `@astrojs/rss` upgraded to `^4.0.19`
- **Updated Tooling & Libraries**:
  - `astro-expressive-code` bumped to `^0.44.0`
  - `daisyui` bumped to `^5.6.10`
  - `tailwindcss` and `@tailwindcss/vite` bumped to `^4.3.2`
  - `eslint-plugin-astro` bumped to `^2.1.1`
  - `eslint` bumped to `^10.6.0`
- **Documentation & Reference Updates**:
  - Main `README.md` and `.starter/README.md` updated to reflect Astro v7.
  - `AGENTS.md` developer guide updated with Astro v7-specific details.
  - Source code comments and metadata in `src/config.ts` and `src/content.config.ts` updated to reference Astro v7.

---

## [1.0.0] - 2026-06-03

### Added

- Initial stable release of **Chirping Astro** theme.
- Multilingual i18n support for post and static page templates.
- Tailwind CSS v4 and daisyUI v5 styling integrations.
- Built-in Sätteri plugins for alerts (`remark-alert`), raw HTML rendering (`remark-ashtml`), and math equations (KaTeX).
- Client-side interactive islands for Theme Toggle, Language Switcher, Table of Contents, Search, and Giscus comments.
