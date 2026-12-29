import { isGithubPagesBuild } from "@/lib/basePath";
import { applyEdits, originalContent, type SiteContent } from "@/lib/content";
import { dashboardApi } from "@/lib/dashboardApi";

type Site = { content: SiteContent; whatsapp: string | null };

const isDevelopment = process.env.NODE_ENV === "development";

/**
 * The site's content with the dashboard's edits applied. In development every
 * request is fresh; a server build refreshes within a minute; the static
 * export keeps what it read at build time.
 */
export async function getSite(): Promise<Site> {
  const originals = { content: originalContent, whatsapp: null };
  if (!dashboardApi) return originals;
  try {
    const response = await fetch(
      `${dashboardApi}/api/v1/website`,
      isDevelopment || isGithubPagesBuild ? {} : { next: { revalidate: 60 } },
    );
    if (!response.ok) throw new Error(`Dashboard answered ${response.status}`);
    const { content, whatsapp } = await response.json();
    return { content: applyEdits(content), whatsapp };
  } catch (error) {
    // Failing keeps the last good version online; publishing the originals
    // would silently undo the edits.
    if (!isDevelopment) throw error;
    console.warn("Dashboard unreachable; showing the original content.");
    return originals;
  }
}
