"use client";

import { useState, type FormEvent } from "react";
import { Card, Text, buttonVariants } from "@/components/base";
import { dashboardApi } from "@/lib/dashboardApi";
import type { Locale } from "@/i18n/routing";

// Generic contact-form field chrome — universal UI labels ("Name",
// "Email", "Message", "Send"), not business information. See
// docs/decisions.md #13 and #21.
const labels = {
  ar: {
    name: "الاسم",
    email: "البريد الإلكتروني",
    phone: "رقم الهاتف (اختياري)",
    topic: "الموضوع",
    message: "الرسالة",
    send: "إرسال",
    sending: "جارٍ الإرسال…",
    sent: "وصلت رسالتك. شكرًا لتواصلك معنا.",
    invalid: "راجع البيانات المكتوبة وحاول مرة أخرى.",
    tooMany: "أرسلت رسائل كثيرة. حاول بعد 15 دقيقة.",
    failed: "تعذر إرسال الرسالة. حاول مرة أخرى.",
    whatsapp: "واتساب",
  },
  en: {
    name: "Name",
    email: "Email",
    phone: "Phone (optional)",
    topic: "Topic",
    message: "Message",
    send: "Send",
    sending: "Sending…",
    sent: "Your message has arrived. Thank you for contacting us.",
    invalid: "Check what you entered and try again.",
    tooMany: "Too many messages. Try again in 15 minutes.",
    failed: "The message could not be sent. Try again.",
    whatsapp: "WhatsApp",
  },
} satisfies Record<Locale, Record<string, string>>;

type Status = "idle" | "sending" | "sent" | "invalid" | "tooMany" | "failed";

const inputClass =
  "rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm text-[var(--color-fg)] outline-none transition-colors focus:border-[var(--color-border-strong)]";
const labelClass = "flex flex-col gap-1.5 text-sm text-[var(--color-fg-muted)]";

export function ContactForm({
  locale,
  heading,
  topics,
  whatsapp,
}: {
  locale: Locale;
  heading: string;
  topics: string[];
  whatsapp: string | null;
}) {
  const text = labels[locale];
  const [topic, setTopic] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "sending") return;
    const form = event.currentTarget;
    const { phone, ...fields } = Object.fromEntries(new FormData(form));
    setStatus("sending");
    try {
      const response = await fetch(`${dashboardApi}/api/v1/website/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, topic, phone: phone || null }),
      });
      if (response.ok) {
        form.reset();
        setTopic("");
        setStatus("sent");
      } else if (response.status === 429) setStatus("tooMany");
      else setStatus(response.status === 400 ? "invalid" : "failed");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <div className="mt-12 grid items-start gap-8 md:grid-cols-2 md:gap-12">
      <div className="flex flex-col gap-5">
        <Text size="lg" className="text-[var(--color-fg)]">
          {heading}
        </Text>

        <div
          role="group"
          aria-label={text.topic}
          className="flex flex-wrap gap-2"
        >
          {topics.map((name, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={topic === name}
              onClick={() => setTopic(topic === name ? "" : name)}
              className={buttonVariants(
                topic === name ? "primary" : "secondary",
                "sm",
              )}
            >
              {name}
            </button>
          ))}
        </div>

        {whatsapp && (
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants("secondary", "md", "self-start")}
          >
            {text.whatsapp}
          </a>
        )}
      </div>

      <Card glow className="p-5 sm:p-6">
        <form
          onSubmit={send}
          onChange={() => status !== "sending" && setStatus("idle")}
          className="flex flex-col gap-3.5"
        >
          <label className={labelClass}>
            {text.name}
            <input
              type="text"
              name="name"
              autoComplete="name"
              maxLength={120}
              required
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            {text.email}
            <input
              type="email"
              name="email"
              autoComplete="email"
              maxLength={254}
              required
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            {text.phone}
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              dir="ltr"
              maxLength={20}
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            {text.message}
            <textarea
              name="message"
              rows={4}
              maxLength={4000}
              required
              className={inputClass}
            />
          </label>
          {/* Bots fill every box; people never see this one. */}
          <input
            type="text"
            name="company"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />
          <button
            type="submit"
            disabled={!dashboardApi || status === "sending"}
            className={buttonVariants(
              "primary",
              "md",
              "self-start disabled:opacity-50",
            )}
          >
            {status === "sending" ? text.sending : text.send}
          </button>
          <p role="status" className="text-sm text-[var(--color-fg)]">
            {status !== "idle" && status !== "sending" && text[status]}
          </p>
        </form>
      </Card>
    </div>
  );
}
