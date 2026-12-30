import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getSite } from "@/lib/site";
import { routing, localeDirections, type Locale } from "@/i18n/routing";
import "@/styles/globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Built only from official copy already used on the page (see
// docs/decisions.md #20). English has no hero subheadline, so it falls back
// to the brand tagline.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const { brand, hero } = (await getSite()).content;
  const title = [brand.name[locale], hero[locale].headline]
    .filter(Boolean)
    .join(" | ");
  const description = hero[locale].subheadline ?? brand.tagline[locale];

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: brand.name[locale],
      locale,
      type: "website",
    },
  };
}

// Any other first segment, such as /robots.txt, is simply not found. Without
// this the page renders with it as the language and crashes.
export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Required for static rendering: without this, next-intl falls back to
  // resolving the locale from the request at render time (via headers()),
  // which is a dynamic API and fails the static export build outright.
  // This makes the locale for this render explicit instead. See
  // docs/decisions.md #17.
  setRequestLocale(locale);

  const direction = localeDirections[locale as Locale];

  return (
    <html
      lang={locale}
      dir={direction}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
