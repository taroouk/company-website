import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().default(4100),
  /** Public address of the company website, for editing its content. */
  WEBSITE_URL: z.url().optional(),
  /** Mail service for new-message notifications: smtps://user:pass@host. */
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
