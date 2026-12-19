/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly SITE_URL?: string;
  readonly CI_SKIP_CONTENT_COLLECTIONS?: string;
  readonly CI_SKIP_RSS_SITEMAP?: string;
  readonly PUBLIC_GISCUS_ENABLED?: string;
  readonly PUBLIC_GISCUS_REPO?: string;
  readonly PUBLIC_GISCUS_REPO_ID?: string;
  readonly PUBLIC_GISCUS_CATEGORY?: string;
  readonly PUBLIC_GISCUS_CATEGORY_ID?: string;
  readonly PUBLIC_GITHUB_HANDLE?: string;
  readonly PUBLIC_GITHUB_REPO?: string;
  readonly PUBLIC_TWITTER_HANDLE?: string;
  readonly PUBLIC_LINKEDIN_HANDLE?: string;
  readonly PUBLIC_CONTACT_EMAIL?: string;
  readonly PUBLIC_GA_ID?: string;
  readonly PUBLIC_ADSENSE_ENABLED?: string;
  readonly PUBLIC_ADSENSE_CLIENT?: string;
  readonly PUBLIC_ADSENSE_SLOT?: string;
  readonly PUBLIC_ADSENSE_IN_ARTICLE_SLOT?: string;
  readonly PUBLIC_ADSENSE_SIDEBAR_SLOT?: string;
  readonly PUBLIC_ADSENSE_SHOW_IN_RAIL?: string;
  readonly PUBLIC_ADSENSE_MID_ARTICLE?: string;
  readonly PUBLIC_ADSENSE_ADS_TXT_EXTRA?: string;
  readonly PUBLIC_SUPPORT_SHOW_ALL?: string;
  readonly PUBLIC_SUPPORT_MESSAGE?: string;
  readonly PUBLIC_SUPPORT_LINKS?: string;
  readonly PUBLIC_SUPPORT_URL?: string;
  readonly PUBLIC_SUPPORT_LABEL?: string;
  readonly PUBLIC_BUYCOFFEE_HANDLE?: string;
  readonly PUBLIC_KOFI_HANDLE?: string;
  readonly PUBLIC_GITHUB_SPONSORS_HANDLE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
