import { about, aboutHeading, aboutSectionHeading } from "@/data/about";
import { brandName, brandTagline } from "@/data/brand";
import { contact, contactHeading } from "@/data/contact";
import { hero } from "@/data/hero";
import { images } from "@/data/images";
import {
  investment,
  investmentHeading,
  investmentSectionHeading,
} from "@/data/investment";
import { metrics, metricsHeading } from "@/data/metrics";
import {
  missionVisionValues,
  missionVisionValuesHeading,
} from "@/data/missionVisionValues";
import { navLinks } from "@/data/navbar";
import {
  projects,
  projectsHeading,
  projectsSectionHeading,
} from "@/data/projects";
import { services, servicesHeading, servicesIntro } from "@/data/services";

/**
 * Everything the dashboard can edit, in page order. The dashboard stores an
 * edit under its path here ("services.items.ar.0.title"), so renaming or
 * reordering entries detaches the edits made to them.
 */
export const originalContent = {
  brand: { name: brandName, tagline: brandTagline },
  nav: navLinks,
  hero,
  metrics: { heading: metricsHeading, items: metrics },
  services: { heading: servicesHeading, intro: servicesIntro, items: services },
  projects: {
    sectionHeading: projectsSectionHeading,
    heading: projectsHeading,
    items: projects,
  },
  about: {
    sectionHeading: aboutSectionHeading,
    heading: aboutHeading,
    text: about,
  },
  pillars: { heading: missionVisionValuesHeading, text: missionVisionValues },
  investment: {
    sectionHeading: investmentSectionHeading,
    heading: investmentHeading,
    text: investment,
  },
  contact: { heading: contactHeading, text: contact },
  images,
};

export type SiteContent = typeof originalContent;

type Node = string | null | { [key: string]: Node };

const isBranch = (node: Node | undefined): node is { [key: string]: Node } =>
  typeof node === "object" && node !== null;

// Used by the code, not shown as text.
const internalKeys = ["id", "href", "image"];

type ContentField = {
  key: string;
  kind: "text" | "image";
  ar: string;
  en: string;
};

/** Lists every editable item; served to the dashboard. */
export function contentFields(): ContentField[] {
  const fields: ContentField[] = [];

  const addTexts = (ar: Node, en: Node, path: string) => {
    if (!isBranch(ar) || !isBranch(en)) {
      fields.push({
        key: path,
        kind: "text",
        ar: String(ar ?? ""),
        en: String(en ?? ""),
      });
      return;
    }
    for (const key of Object.keys(ar)) {
      if (!internalKeys.includes(key)) {
        addTexts(ar[key], en[key], `${path}.${key}`);
      }
    }
  };
  const walk = (node: Node, path: string) => {
    if (!isBranch(node)) return;
    if ("ar" in node && "en" in node) {
      addTexts(node.ar, node.en, `${path}.*`);
      return;
    }
    for (const key of Object.keys(node)) walk(node[key], `${path}.${key}`);
  };

  const { images: pictures, ...sections } = originalContent;
  for (const [name, section] of Object.entries(sections)) {
    walk(section as unknown as Node, name);
  }
  for (const [id, path] of Object.entries(pictures)) {
    fields.push({ key: `images.${id}`, kind: "image", ar: path, en: path });
  }
  return fields;
}

/** Edits whose place no longer exists are ignored. */
export function applyEdits(edits: Record<string, string>): SiteContent {
  const content = structuredClone(originalContent);
  for (const [path, value] of Object.entries(edits)) {
    const keys = path.split(".");
    const last = keys.pop()!;
    let node: Node | undefined = content as unknown as Node;
    for (const key of keys) {
      node = isBranch(node) && Object.hasOwn(node, key) ? node[key] : undefined;
    }
    if (
      isBranch(node) &&
      Object.hasOwn(node, last) &&
      !isBranch(node[last]) &&
      !internalKeys.includes(last)
    ) {
      node[last] = value;
    }
  }
  return content;
}
