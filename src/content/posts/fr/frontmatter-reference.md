---
title: 'Référence du frontmatter : tous les champs reconnus par ce thème'
description: 'Référence complète du schéma de frontmatter pour les articles et les pages — champs requis et optionnels, valeurs par défaut, règles de validation et rôle de chacun.'
pubDate: 2026-04-29
updatedDate: 2026-12-17
tags: [redaction, frontmatter, schema, reference]
categories: [Référence]
translationKey: frontmatter-reference
toc: true
---

Ce thème utilise les **Content Collections d'Astro** avec un schéma
[Zod](https://zod.dev) strict. Chaque article et chaque page sont
typés à la compilation : un champ requis manquant ou une faute de
frappe dans `pubDate` fait échouer le build au lieu de casser
silencieusement le site.

Le schéma complet vit dans
[src/content.config.ts](src/content.config.ts). Voici à quoi sert
chaque champ, quand l'utiliser, et sa valeur par défaut.

## Champs requis

| Champ         | Type   | Notes                                              |
| ------------- | ------ | -------------------------------------------------- |
| `title`       | string | 1–140 caractères. Utilisé comme `<title>`, OG, H1. |
| `description` | string | 1–280 caractères. Méta description, OG, RSS.       |
| `pubDate`     | date   | Coercé depuis toute chaîne ISO valide.             |

Pour les pages (`src/content/pages/**`), `pubDate` est **optionnel** —
les pages ne sont ni paginées ni archivées.

## Champs optionnels, en clair

### `updatedDate`

```yaml
updatedDate: 2026-05-12
```

À renseigner à chaque modification significative. Cela alimente la
ligne « Mis à jour » de l'en-tête de l'article, la balise RSS
`<updated>`, le meta OG `article:modified_time` et l'entrée du sitemap.

### `tags` et `categories`

```yaml
tags: [typescript, astro, accessibilite]
categories: [Tutoriels]
```

Les deux ont pour défaut `[]`. Les tags alimentent l'index `/fr/tags/...`,
les catégories alimentent `/fr/categories/...`. Aucune casse n'est
imposée — choisissez une convention et tenez-la.

### `draft`

```yaml
draft: true
```

Défaut `false`. Quand vrai, l'article est inclus en mode dev mais
**exclu** des builds de production, du sitemap et du flux RSS.

### `unlisted` et `unlistedHideFromSeo`

```yaml
unlisted: true
```

Défaut `false`. Quand vrai, l'article est **compilé et déployé** (son
URL fonctionne) mais masqué de toutes les surfaces de listing : page
d'accueil, archives, tags, catégories, RSS et sitemap. Utilisez cela
pour partager un article par lien direct sans le faire remonter dans
la navigation.

```yaml
unlistedHideFromSeo: false
```

Contrôle la balise `<meta name="robots" content="noindex, nofollow">`
indépendamment. Vaut `true` par défaut quand `unlisted: true`. Mettez
`false` pour garder un article non listé indexable par les moteurs de
recherche, ou `true` sur un article listé pour le cacher des moteurs
de recherche sans le retirer des listings.

Consultez le [guide des articles non listés](/fr/posts/unlisted-posts)
pour l'explication complète et une démo en direct.

### `heroImage` et `heroImageAlt`

```yaml
heroImage: ../../../assets/images/posts/featured-images-and-media/coastline.jpg
heroImageAlt: 'Une longue exposition de vagues sur une côte rocheuse'
```

Trois formes sont acceptées :

- Un chemin **relatif au fichier markdown** vers
  `src/assets/images/posts/<post-identifier>/` —
  résolu via le helper `image()` d'Astro, entièrement optimisé
  (WebP + `srcset` responsive). Recommandé.
- Un chemin absolu sous `/public/...` — servi tel quel, sans
  optimisation.
- Une URL externe `https://...` — optimisée au build si l'hôte est
  autorisé dans `image.remotePatterns` (voir
  [`astro.config.mjs`](astro.config.mjs)).

L'image est utilisée comme vignette de carte sur les listings et
comme bannière sur la page d'article. `heroImageAlt` devient
l'attribut `alt` — remplissez-le toujours.

L'article compagnon
[Images à la une & médias](/fr/posts/featured-images-and-media) entre
dans le détail de l'auteur d'images.

### `featuredImageDisplay`

```yaml
featuredImageDisplay: 'list-only'
```

Contrôle où `heroImage` est affichée visuellement (la balise Open Graph
`og:image` continue d'utiliser `heroImage` dès qu'elle est définie) :

- `'default'` (ou omis) : hérite de `SITE.showFeaturedImages` dans
  [src/config.ts](src/config.ts) (qui accepte `boolean` ou `'show' | 'hide' | 'list-only' | 'post-only'`).
- `'show'` : afficher sur les cartes de listing et sur la page d'article.
- `'hide'` : masquer sur les cartes de listing et sur la page d'article.
- `'list-only'` : afficher sur les cartes de listing et `<PostEmbed />`, masquer dans l'article.
- `'post-only'` : masquer sur les cartes de listing, afficher dans l'article.

Préférez `featuredImageDisplay` à `showFeaturedImage`, notamment avec
les éditeurs visuels de frontmatter qui suppriment les clés booléennes à
`false`. Consultez le
[simulateur interactif de visibilité des images à la une](/fr/posts/featured-image-display-playground)
pour tester toutes les combinaisons en direct.

### `showFeaturedImage`

```yaml
showFeaturedImage: false
```

Ancien override booléen par article de `SITE.showFeaturedImages` (`true` →
`'show'`, `false` → `'hide'`). Pris en compte uniquement si
`featuredImageDisplay` est omis ou vaut `'default'`.

Pour le comportement de hauteur des cartes de listing (fixe vs
dynamique), utilisez `SITE.dynamicPostCardHeight` dans
[src/config.ts](src/config.ts) comme défaut global, ou
`dynamicPostCardHeight` dans le frontmatter pour un override par
article.

### `dynamicPostCardHeight`

```yaml
dynamicPostCardHeight: true
```

Override optionnel par article de `SITE.dynamicPostCardHeight`. Cela
agit uniquement sur le comportement de la carte de l'article dans les
listings horizontaux :

- `true` : la carte peut s'étendre (hauteur dynamique).
- `false` : la carte garde une hauteur fixe style Chirpy.
- omis : retour au réglage global `SITE.dynamicPostCardHeight`.

### `support`, `supportText` et `supportLinks`

```yaml
support: true
supportText: 'Ce guide vous a aidé ? Soutenez la maintenance du projet.'
supportLinks:
  - label: 'GitHub Sponsors'
    url: 'https://github.com/sponsors/kannansuresh'
    icon: 'lucide:heart'
  - label: 'Buy me a coffee'
    url: 'https://www.buymeacoffee.com/votre-identifiant'
    icon: 'lucide:coffee'
```

Contrôle la bannière multi-fournisseurs `<SupportCTA />` rendue en bas
des articles :

- `support` : activation (`true`) ou désactivation (`false`) sur cet
  article. Retombe sur `SUPPORT.showOnAllPosts` dans
  [src/config.ts](src/config.ts).
- `supportText` : remplace `SUPPORT.defaultMessage` pour cet article.
- `supportLinks` : remplace `SUPPORT.links` par des boutons propres à
  l'article ou au projet (`{ label, url, icon? }`). Un tableau non vide
  active aussi la bannière sauf si `support: false`.
- `buycoffee` / `buycoffeetext` : alias rétrocompatibles pour `support`
  et `supportText`.

Voir le guide
[Bannières de soutien, GA4 et AdSense](/fr/posts/support-analytics-and-adsense)
pour la configuration via `.env` et `src/config.ts`.

### `canonicalURL`

```yaml
canonicalURL: https://exemple.com/url/canonique/
```

Override optionnel pour `<link rel="canonical">`. Utile lorsque
l'article est republié et existe ailleurs en version officielle.

### `comments`

```yaml
comments: false
```

Bascule par article pour Giscus. Si omis, suit le réglage global
`GISCUS.enabled`. Mettre explicitement `false` pour désactiver les
commentaires sur un article (par exemple cette page de référence).

### `ads` et `adPlacement`

```yaml
ads: false
adPlacement: 'end-only'
```

Contrôle par article pour Google AdSense (lorsque `ADSENSE.enabled` vaut `true`) :

- `ads` : mettre `false` pour désactiver toutes les annonces (et ne pas charger `adsbygoogle.js`) sur cet article. Les articles `unlisted: true` valent `false` par défaut sauf `ads: true`.
- `adPlacement` : `'auto'` (défaut : injection mi-article selon le nombre de mots + bloc de fin), `'end-only'` (uniquement le bloc de fin), ou `'none'` (aucune annonce).

Voir le [guide de configuration Google AdSense](/fr/posts/adsense-setup-guide) pour tous les détails.

### `toc`

```yaml
toc: false
```

Défaut `true`. La table des matières flottante de droite est construite
à partir des H2–H4 avec scroll-spy. Certains articles (un essai photo,
une annonce courte) se lisent mieux sans — mettez `toc: false`.

### `pinned`

```yaml
pinned: true
```

Les articles épinglés se classent toujours en tête des listings et
de la page d'accueil. À utiliser avec parcimonie.

### `math`

```yaml
math: true
```

Active KaTeX sur l'article. La feuille de style (`katex.min.css`,
~29 ko) n'est chargée **que** sur les pages qui activent ce drapeau.
Voir l'[article sur les mathématiques](/fr/posts/latex-math-with-katex).

### `lang`

```yaml
lang: fr
```

Override de locale. Le thème **infère** normalement la locale depuis
le chemin du fichier (`posts/en/...` → `en`, `posts/fr/...` → `fr`),
donc rarement utile.

### `translationKey`

```yaml
translationKey: welcome
```

Le pont entre les versions EN et FR du même article. Deux articles
qui partagent la même `translationKey` sont considérés comme
traductions l'un de l'autre ; le sélecteur de langue s'en sert pour
emmener le lecteur sur la version équivalente plutôt que vers la
page d'accueil de la locale. Si omis, le thème retombe sur le slug
du fichier. L'[article sur l'i18n](/fr/posts/i18n-bilingual-content)
détaille tout cela.

## Champs exclusifs aux pages : `showInNav`, `navLabel`, `navIcon`, `navOrder`

Les pages (`src/content/pages/**`) acceptent tout ce que les articles
acceptent (avec `pubDate` optionnel) et sont routées automatiquement
vers `/<slug>/` (ou `/<locale>/<slug>/`) par
[`src/pages/[...locale]/[page].astro`](src/pages/[...locale]/[page].astro).
Quatre champs optionnels pilotent leur ajout dans la barre latérale :

```yaml
showInNav: true
navLabel: 'Outils'
navIcon: 'lucide:laptop'
navOrder: 50
```

- `showInNav` : défaut `false`. Quand vrai, `Sidebar.astro` ajoute la
  page à la navigation latérale (sauf si la route existe déjà dans `NAV`).
- `navLabel` : libellé alternatif dans la barre latérale (défaut :
  `title`).
- `navIcon` : icône Iconify optionnelle (défaut : `lucide:file-text`).
- `navOrder` : ordre de tri croissant après les liens `NAV` statiques
  (défaut : `100` ; égalité départagée par `title`).

Pour exclure une page utilitaire des moteurs de recherche, mettez
`unlistedHideFromSeo: true` (ou `unlisted: true`, qui active
`unlistedHideFromSeo` par défaut) — la route dynamique transmet ce
drapeau à `<PageLayout noindex={...} />` pour émettre
`<meta name="robots" content="noindex, nofollow">`.

Voir
[Pages dynamiques, PostEmbed, redirections et CSS](/fr/posts/custom-pages-embeds-and-redirects)
pour des exemples complets.

## Un exemple complet

```yaml title="src/content/posts/fr/exemple.md" frame="code"
---
title: Un exemple complet
description: Démontre tous les champs en un seul fichier.
pubDate: 2026-05-01
updatedDate: 2026-05-03
tags: [exemple, reference]
categories: [Référence]
draft: false
unlisted: false
heroImage: ../../../assets/images/posts/featured-images-and-media/coastline.jpg
heroImageAlt: Une longue exposition d'une côte rocheuse
showFeaturedImage: true
canonicalURL: https://exemple.com/exemple/
comments: true
toc: true
pinned: false
math: false
translationKey: exemple
---
```

## Erreurs de validation possibles

| Erreur                            | Signification                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| `pubDate: Required`               | `pubDate` oublié (ou mal orthographié).                                            |
| `description: Too long (max 280)` | Description supérieure à 280 caractères.                                           |
| `heroImage: Invalid URL`          | (URL externe qui échoue au parse Zod.)                                             |
| `Cannot find module '...'`        | Chemin d'import MDX incorrect — vérifier le chemin relatif vers `src/components/`. |

Les commentaires sont volontairement **désactivés** sur cet article
via `comments: false` — c'est une référence, pas une discussion.
