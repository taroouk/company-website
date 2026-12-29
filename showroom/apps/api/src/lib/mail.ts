import type { SendMessage } from "@showroom/shared";
import { createTransport } from "nodemailer";
import type { Config } from "../config.ts";

export type Notify = (to: string, message: SendMessage) => Promise<unknown>;

/** Null when no mail service is configured; messages still reach the dashboard. */
export function createNotify(config: Config): Notify | null {
  if (!config.SMTP_URL || !config.MAIL_FROM) return null;
  const transport = createTransport(config.SMTP_URL);
  return (to, message) =>
    transport.sendMail({
      from: config.MAIL_FROM,
      to,
      replyTo: { name: message.name, address: message.email },
      subject: `Website message: ${message.topic || message.name}`,
      text: [
        `Name: ${message.name}`,
        `Email: ${message.email}`,
        `Phone: ${message.phone ?? "-"}`,
        `Topic: ${message.topic || "-"}`,
        "",
        message.message,
      ].join("\n"),
    });
}
