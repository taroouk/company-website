import { contentFields } from "@/lib/content";

// Tells the dashboard what it can edit; becomes a plain file when exported.
export const dynamic = "force-static";

export function GET() {
  return Response.json(contentFields());
}
