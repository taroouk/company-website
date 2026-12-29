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
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  MAIL_FROM: z.string().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export type Config = z.infer<typeof schema>;

const checked = schema
  .refine((c) => !c.SMTP_URL === !c.MAIL_FROM, {
    message: "Set SMTP_URL and MAIL_FROM together",
    path: ["MAIL_FROM"],
  })
  // The secret `npm run dev` uses is public.
  .refine(
    (c) =>
      c.NODE_ENV !== "production" ||
      !c.JWT_SECRET.startsWith("local-development"),
    { message: "Choose your own secret", path: ["JWT_SECRET"] },
  );

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // A variable left blank, as in .env.example, is one that is not set.
  const set = Object.fromEntries(Object.entries(env).filter(([, v]) => v));
  const parsed = checked.safeParse(set);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
