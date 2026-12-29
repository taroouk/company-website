/** Checks the mail settings: MAIL_TO=you@example.com node dist/test-mail.js */
import { createTransport } from "nodemailer";
import { z } from "zod";

const env = z
  .object({
    SMTP_URL: z.url(),
    MAIL_FROM: z.string().min(1),
    MAIL_TO: z.email(),
  })
  .parse(process.env);
await createTransport(env.SMTP_URL).sendMail({
  from: env.MAIL_FROM,
  to: env.MAIL_TO,
  subject: "Techno Showroom test message",
  text: "Mail delivery works.",
});
console.log(`Sent to ${env.MAIL_TO}`);
