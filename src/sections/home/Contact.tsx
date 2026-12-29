import { Section } from "@/components/base";
import { SectionHeading } from "@/components/layouts/SectionHeading";
import type { SiteContent } from "@/lib/content";
import type { Locale } from "@/i18n/routing";
import { ContactForm } from "./ContactForm";

/**
 * The PDF supplies a heading pair, one tagline sentence, and three
 * quick-action labels for Contact — nothing else, so no phone, address,
 * hours, or social links are shown (docs/decisions.md #13). The quick
 * actions choose the message's topic; the WhatsApp link appears once the
 * Techno team sets a number in the dashboard (docs/decisions.md #21).
 */
export function Contact({
  locale,
  content: { contact },
  whatsapp,
}: {
  locale: Locale;
  content: Pick<SiteContent, "contact">;
  whatsapp: string | null;
}) {
  const { heading, quickActions } = contact.text[locale];

  return (
    <Section id="contact">
      <SectionHeading
        heading={contact.heading}
        locale={locale}
        align="center"
      />
      <ContactForm
        locale={locale}
        heading={heading}
        topics={quickActions}
        whatsapp={whatsapp}
      />
    </Section>
  );
}
