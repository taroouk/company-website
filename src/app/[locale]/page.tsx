import { PageShell } from "@/components/layouts/PageShell";
import {
  Navbar,
  Hero,
  Metrics,
  Services,
  Projects,
  About,
  MissionVisionValues,
  Investment,
  Contact,
  Footer,
} from "@/sections/home";
import { getSite } from "@/lib/site";
import type { Locale } from "@/i18n/routing";

// The [locale] layout already validates the locale (notFound() otherwise),
// so this page can trust the param.
export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = (await params) as { locale: Locale };
  const { content, whatsapp } = await getSite();
  // Client components: pass only what they use, since it is sent to the browser.
  const { brand, nav, hero, projects, images } = content;

  return (
    <PageShell
      header={<Navbar locale={locale} content={{ brand, nav, hero }} />}
      footer={<Footer locale={locale} content={content} />}
    >
      <Hero locale={locale} content={content} />
      <Metrics locale={locale} content={content} />
      <Services locale={locale} content={content} />
      <Projects locale={locale} content={{ projects, images }} />
      <About locale={locale} content={content} />
      <MissionVisionValues locale={locale} content={content} />
      <Investment locale={locale} content={content} />
      <Contact locale={locale} content={content} whatsapp={whatsapp} />
    </PageShell>
  );
}
