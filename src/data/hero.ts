import type { LocalizedBody } from "./types";

export type HeroBody = {
  /** Full official headline, used for metadata / a11y. */
  headline: string | null;
  subheadline: string | null;
  primaryCta: string | null;
  secondaryCta: string | null;
};

// Source: docs/official-content.pdf, page 1, "قسم البانر الرئيسي (Hero Section)".
export const hero: LocalizedBody<HeroBody> = {
  ar: {
    headline: "نُطوّر اليوم.. نُدير المستقبل",
    subheadline:
      "حلول ذكية متكاملة لتطوير خدمات البيع، والتجهيزات الميدانية، والشبكات الإعلانية الرقمية للمؤسسات والشركات.",
    primaryCta: "استكشف خدماتنا",
    secondaryCta: "تواصل معنا",
  },
  en: {
    // Faithful translation, only used in the page title and the
    // screen-reader-only `<h1>` (the image itself carries its own baked-in
    // — untranslatable — copy, so this never renders as visible text). Matches the English gloss
    // already recorded for this headline in docs/decisions.md #1.
    headline: "We develop today.. we manage the future",
    subheadline: null,
    // CTA translations confirmed directly by the client in chat on
    // 2026-08-16.
    primaryCta: "Explore Our Services",
    secondaryCta: "Contact Us",
  },
};
