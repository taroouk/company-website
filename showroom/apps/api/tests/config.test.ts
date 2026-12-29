import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";

const base = {
  DATABASE_URL: "postgres://localhost/showroom",
  JWT_SECRET: "x".repeat(32),
};

describe("settings", () => {
  it("treats a blank line from .env.example as not set", () => {
    const config = loadConfig({
      ...base,
      PORT: "",
      WEBSITE_URL: "",
      SMTP_URL: "",
      MAIL_FROM: "",
    });
    expect(config.PORT).toBe(4100);
    expect(config.WEBSITE_URL).toBeUndefined();
    expect(config.SMTP_URL).toBeUndefined();
  });

  it.each([
    { SMTP_URL: "smtps://u:p@mail.example:465" },
    { MAIL_FROM: "site@example.com" },
    { SMTP_URL: "mail.example", MAIL_FROM: "site@example.com" },
    { JWT_SECRET: "local-development-secret-not-for-production" },
  ])("refuses to start with %o", (changes) => {
    expect(() => loadConfig({ ...base, ...changes })).toThrow();
  });
});
