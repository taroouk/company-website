import type { Bilingual, LocalizedBody } from "./types";

export type Project = {
  id: string;
  title: string;
  description: string;
  /** Local image path — see docs/assets.md. */
  image: string;
};

// Source: docs/official-content.pdf, page 2,
// "قسم المشاريع والأعمال الميدانية (Projects Portfolio)" >
// "مشاريع الركائز الأربع الكبرى (Featured Case Studies)".
export const projectsSectionHeading: Bilingual = {
  ar: "قسم المشاريع والأعمال الميدانية",
  en: "Projects Portfolio",
};

export const projectsHeading: Bilingual = {
  ar: "مشاريع الركائز الأربع الكبرى",
  en: "Featured Case Studies",
};

// Real supplied assets (public/assets/projects/), mapped in the exact
// sequential order the client specified — project-01 through project-04
// against this array's existing project order.
const projectImages: Record<string, string> = {
  "smart-car-parking": "/assets/projects/project-01.jpg",
  "smart-car-wash": "/assets/projects/project-02.jpg",
  "outdoor-sales-outlets": "/assets/projects/project-03.jpg",
  "metro-ads-network": "/assets/projects/project-04.jpg",
};

// English is a faithful translation of the Arabic copy. The two Arabic
// fields marked below were corrected by the client in chat on 2026-08-18,
// replacing the original PDF-sourced "Transit & LRT Stations" /
// "Metro Advertising Network" pairing — this resolved a flagged mismatch
// where project-03.jpg (a mobile sales kiosk) never actually depicted a
// transit station. See docs/decisions.md #19 and docs/company-registration.md.
const projectsBase: LocalizedBody<Omit<Project, "image">[]> = {
  ar: [
    {
      id: "smart-car-parking",
      title: "مواقف السيارات الذكية",
      description:
        "تجهيز وإدارة مواقف آلية رأسية وأوتوماتيكية متطورة تعتمد على أحدث برمجيات التحكم الذكي.",
    },
    {
      id: "smart-car-wash",
      title: "المغاسل الذاتية الذكية",
      description:
        "حلول غسيل السيارات الآلي المتكامل في كبائن زجاجية ذكية تعمل دون لمس وبكفاءة تشغيلية فائقة.",
    },
    {
      // Corrected — was "محطات النقل والـ LRT" / a transit-stations
      // description that didn't match project-03.jpg's actual photo (a
      // mobile sales kiosk truck). Description is quoted directly from
      // the company's official purpose clause, "تطوير منافذ البيع
      // ومنافذ التوزيع" — see docs/company-registration.md.
      id: "outdoor-sales-outlets",
      title: "تطوير منافذ البيع الخارجية الثابتة والمتحركة للشركات",
      description:
        "تصميم وتطوير وتجهيز وإدارة منافذ ونقاط البيع الخارجية، الثابتة والمتحركة، لصالح الشركات والمؤسسات المختلفة.",
    },
    {
      // Title corrected — was "شبكة إعلانات المترو"; description kept as
      // originally sourced from the PDF, still accurate under the new
      // title.
      id: "metro-ads-network",
      title: "شبكة الإعلانات الذكية في خطوط النقل الكهربائي",
      description:
        "شاشات إعلامية ورقمية ذات دقة عالية مخصصة لمحطات المترو الرئيسية والمساحات التجارية.",
    },
  ],
  en: [
    {
      id: "smart-car-parking",
      title: "Smart Car Parking",
      description:
        "Outfitting and managing advanced vertical, automated parking facilities powered by the latest smart-control software.",
    },
    {
      id: "smart-car-wash",
      title: "Smart Self-Service Car Wash",
      description:
        "Fully automated car-wash solutions in smart glass cabins that operate touch-free with exceptional operational efficiency.",
    },
    {
      id: "outdoor-sales-outlets",
      title:
        "Development of Fixed and Mobile External Sales Outlets for Companies",
      description:
        "Designing, developing, outfitting, and managing external sales and point-of-sale outlets, both fixed and mobile, for various companies and institutions.",
    },
    {
      id: "metro-ads-network",
      title: "Smart Advertising Network on Electric Transit Lines",
      description:
        "High-resolution digital media screens dedicated to major metro stations and commercial spaces.",
    },
  ],
};

export const projects: LocalizedBody<Project[]> = {
  ar: projectsBase.ar.map((p) => ({ ...p, image: projectImages[p.id] })),
  en: projectsBase.en.map((p) => ({ ...p, image: projectImages[p.id] })),
};
