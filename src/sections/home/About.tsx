import Image from "next/image";
import { Section, Text } from "@/components/base";
import { SectionHeading } from "@/components/layouts/SectionHeading";
import { logos } from "@/data/brand";
import { withBasePath } from "@/lib/basePath";
import { siteImage } from "@/lib/siteImage";
import type { SiteContent } from "@/lib/content";
import type { Locale } from "@/i18n/routing";

/**
 * Media panel uses the real supplied photo (public/assets/about/about-main.jpg,
 * ~4:3 already) — not the earlier brand-pattern placeholder built from the
 * icon mark, now that a real asset exists for this section.
 */
export function About({
  locale,
  content: { about, brand, images },
}: {
  locale: Locale;
  content: Pick<SiteContent, "about" | "brand" | "images">;
}) {
  const { body } = about.text[locale];
  const tagline = brand.tagline[locale];

  return (
    <Section id="about">
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-14">
        <div className="flex flex-col gap-6">
          <Image
            src={withBasePath(logos.full)}
            alt={brand.name[locale]}
            width={244}
            height={203}
            className="h-14 w-auto self-start"
          />

          <SectionHeading
            heading={about.sectionHeading}
            locale={locale}
            align="start"
            description={about.heading[locale]}
          />

          <Text muted className="max-w-xl leading-[var(--leading-relaxed)]">
            {body}
          </Text>

          {tagline && (
            <Text size="sm" className="text-[var(--color-fg-muted)]">
              {tagline}
            </Text>
          )}
        </div>

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-glow)]">
          <Image
            {...siteImage(images.about)}
            alt={about.heading[locale]}
            fill
            sizes="(min-width: 768px) 42vw, 90vw"
            className="object-cover"
          />
        </div>
      </div>
    </Section>
  );
}
