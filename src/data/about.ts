import type { Bilingual, LocalizedBody } from "./types";

export type AboutBody = {
  body: string;
};

// Source: docs/official-content.pdf, page 2,
// "قسم عن الشركة والحلول الفنية (About Us & Methodology)" > "من نحن؟ (Corporate Identity)".
export const aboutSectionHeading: Bilingual = {
  ar: "قسم عن الشركة والحلول الفنية",
  en: "About Us & Methodology",
};

export const aboutHeading: Bilingual = {
  ar: "من نحن؟",
  en: "Corporate Identity",
};

// Opening sentence corrected by the client in chat on 2026-08-18 (the rest
// of the paragraph — "نعمل في مجالات..." — was explicitly kept as-is). See
// docs/decisions.md #19.
export const about: LocalizedBody<AboutBody> = {
  ar: {
    body: "شركة رائدة في تطوير خدمات البيع للشركات والخدمات الميدانية. نعمل في مجالات الإعلانات الذكية، تطوير المراكز التجارية، الخدمات الذكية، ومقرات البيع الذاتي، بفريق من الخبراء وشركاء استراتيجيين لتحقيق أعلى قيمة لعملائنا وتأمين استدامة تشغيلية مبتكرة.",
  },
  en: {
    body: "A leading company in developing sales services for companies and field services. We work across smart advertising, commercial-center development, smart services, and self-service sales outlets, with a team of experts and strategic partners to deliver the highest value to our clients and secure innovative operational sustainability.",
  },
};
