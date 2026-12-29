import { withBasePath } from "@/lib/basePath";
import { dashboardApi } from "@/lib/dashboardApi";

/**
 * Props for `<Image>`. A picture uploaded in the dashboard comes straight
 * from its API, unoptimized: next/image refuses hosts it was not built with.
 */
export function siteImage(path: string): { src: string; unoptimized?: true } {
  return path.startsWith("/api/")
    ? { src: `${dashboardApi}${path}`, unoptimized: true }
    : { src: withBasePath(path) };
}
