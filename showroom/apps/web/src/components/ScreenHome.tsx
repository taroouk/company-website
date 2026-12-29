import {
  carCategories,
  leadBudgets,
  leadPurposes,
  leadTimings,
  type CatalogueCar,
  type Dealership,
  type InventorySummary,
  type OwnDevice,
  type ScreenContent,
  type ScreenOffers,
  type ScreenSection,
} from "@showroom/shared";
import { useState, type ReactNode } from "react";
import { demoOffers } from "../lib/demoContent";
import { useI18n } from "../lib/i18n";
import { box, SampleTag, screenSectionViews } from "./ScreenSections";
import { LanguageButton } from "./ui";

// Section headings appear in both languages at once, as in the mockups.
const sectionText = {
  cars: {
    ar: {
      title: "استكشف السيارات والمخزون",
      about: "البحث الفوري وتوفر الموديلات والألوان عبر الفروع",
      action: "استعراض المخزون",
    },
    en: {
      title: "Explore Cars & Branches",
      about: "Search models and colours across all branches",
      action: "Browse Inventory",
    },
  },
  finance: {
    ar: {
      title: "أنظمة وحاسبة التقسيط",
      about: "مقارنة فورية وعروض تمويل البنوك والشركات",
      action: "احسب قسطك الآن",
    },
    en: {
      title: "Installment Calculator",
      about: "Compare finance offers from banks and companies",
      action: "Calculate Installment",
    },
  },
  reception: {
    ar: {
      title: "استقبال وفلترة العملاء",
      about: "تسجيل سريع وتوجيه فوري لمندوب المبيعات المختص",
      action: "ابدأ التسجيل السريع",
    },
    en: {
      title: "30-Second Client Filtering",
      about: "Quick check-in, straight to the right sales consultant",
      action: "Start Fast Intake",
    },
  },
  offers: {
    ar: {
      title: "عروض وإعلانات الفروع",
      about: "أحدث الخصومات وحملات التمويل الحصرية",
      action: "عرض كل العروض",
    },
    en: {
      title: "Branch Offers & Promotions",
      about: "The latest discounts and exclusive finance campaigns",
      action: "View All Offers",
    },
  },
} as const;

const iconPaths: Record<ScreenSection | "pin", string> = {
  cars: "M5 11l1.6-4.4A2 2 0 0 1 8.5 5.3h7a2 2 0 0 1 1.9 1.3L19 11m-14 0h14m-14 0a2 2 0 0 0-2 2v4h18v-4a2 2 0 0 0-2-2M5 17v2m14-2v2M7 14h.01M17 14h.01",
  finance:
    "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01",
  reception:
    "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  offers: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9zM7.5 7.5h.01M10 14l4-4",
  pin: "M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
};

function Icon({
  name,
  className,
}: {
  name: keyof typeof iconPaths;
  className: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

const carShapes = {
  suv: "M6 34v-9q1-4 8-5l10-10q2-2 6-2h30q5 0 8 4l7 9 9 2q4 1 4 5v6z",
  sedan: "M4 34v-6q1-4 9-5l14-8q4-3 9-3h15q6 0 11 5l7 6 13 2q6 1 6 5v4z",
  coupe: "M3 34v-5q2-4 11-6l15-8q6-3 12-3h8q8 0 15 6l7 5 12 2q6 2 6 5v4z",
};

function CarShape({ shape }: { shape: keyof typeof carShapes }) {
  return (
    <svg viewBox="0 0 94 44" aria-hidden="true" className="mx-auto h-14 w-full">
      <path d={carShapes[shape]} fill="#7f9bb8" />
      {[22, 71].map((x) => (
        <circle
          key={x}
          cx={x}
          cy="34"
          r="7"
          fill="#07101f"
          stroke="#c7d6e6"
          strokeWidth="2.5"
        />
      ))}
    </svg>
  );
}

const showsSamples = (
  section: ScreenSection,
  { stock, offers }: PreviewProps,
): boolean =>
  section === "cars"
    ? stock.hasSamples
    : section !== "reception" && offers === null;
const longestPeriod = 84;

const branchShapes = ["suv", "sedan", "coupe"] as const;

function CarsPreview({ stock }: PreviewProps) {
  const { t, lang, localName } = useI18n();
  const branches = stock.byBranch.filter((branch) => branch.count > 0);
  return (
    <>
      <ul className="grid grid-cols-4 gap-2 text-center text-sm">
        {carCategories.map((category) => (
          <li
            key={category}
            className="rounded-md border border-panel-line py-1.5"
          >
            {t(`category_${category}`)}: {stock.byCategory[category]}
          </li>
        ))}
      </ul>
      <ul className="grid grid-cols-3 gap-3 text-center text-sm">
        {branches.map((branch, i) => (
          <li key={branch.id} className={`${box} px-2 pt-2 pb-1.5`}>
            <CarShape shape={branchShapes[i % branchShapes.length]!} />
            {localName(branch)}: {branch.count}{" "}
            {lang === "ar" ? "سيارة" : "cars"}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 text-sm">
        {t("availableColors")}
        {stock.colors.map((color) => (
          <span
            key={color}
            style={{ background: color }}
            className="size-5 rounded-full border border-white/60"
          />
        ))}
      </div>
    </>
  );
}

interface PreviewProps {
  stock: InventorySummary;
  offers: ScreenOffers | null;
}

function FinancePreview({ offers }: PreviewProps) {
  const { t, lang } = useI18n();
  const { downPaymentPercent, months, plans } = offers ?? demoOffers;
  const sliders = [
    {
      label:
        lang === "ar"
          ? `المقدم: ${downPaymentPercent}%`
          : `Down payment: ${downPaymentPercent}%`,
      percent: downPaymentPercent,
    },
    {
      label:
        lang === "ar"
          ? `مدة السداد: ${months} شهرًا`
          : `Period: ${months} months`,
      percent: Math.min(100, (months / longestPeriod) * 100),
    },
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-5 text-sm">
        {sliders.map((slider) => (
          <div key={slider.label}>
            {slider.label}
            <div className="mt-2 h-2 rounded-full bg-panel-line">
              <div
                style={{ width: `${slider.percent}%` }}
                className="h-full rounded-full bg-electric"
              />
            </div>
          </div>
        ))}
      </div>
      {plans.length ? (
        <ul className="grid auto-cols-fr grid-flow-col gap-3 text-sm">
          {plans.map((plan, i) => (
            <li key={i} className={`${box} p-3`}>
              <strong className="block font-semibold">
                {lang === "ar" ? plan.nameAr : plan.nameEn}
              </strong>
              {lang === "ar" ? plan.termsAr : plan.termsEn}
            </li>
          ))}
        </ul>
      ) : (
        <p className={`${box} p-3 text-center text-sm`}>{t("noPlans")}</p>
      )}
    </>
  );
}

function ReceptionPreview() {
  const { t } = useI18n();
  const steps = [
    { name: t("purpose"), options: leadPurposes.map((v) => t(`purpose_${v}`)) },
    { name: t("budget"), options: leadBudgets.map((v) => t(`budget_${v}`)) },
    { name: t("timing"), options: leadTimings.map((v) => t(`timing_${v}`)) },
  ];
  return (
    <ol className="grid grid-cols-3 gap-3 text-sm">
      {steps.map((step, i) => (
        <li key={i} className="grid content-start gap-2">
          <span className="flex items-center gap-2 font-semibold">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-panel-line">
              {i + 1}
            </span>
            {step.name}
          </span>
          {step.options.map((option) => (
            <span key={option} className={`${box} px-2 py-1.5 text-center`}>
              {option}
            </span>
          ))}
        </li>
      ))}
    </ol>
  );
}

function OffersPreview({ offers }: PreviewProps) {
  const { t, lang } = useI18n();
  const { offer } = offers ?? demoOffers;
  if (!offer) {
    return <p className={`${box} p-4 text-center`}>{t("noOffers")}</p>;
  }
  return (
    <div className={`${box} flex items-center gap-4 p-4`}>
      <div className="grid gap-1">
        <strong className="text-lg font-semibold">
          {lang === "ar" ? offer.titleAr : offer.titleEn}
        </strong>
        <span className="text-sm">
          {lang === "ar" ? offer.termsAr : offer.termsEn}
        </span>
      </div>
      <div className="w-32 shrink-0 text-center text-sm">
        <span className="rounded bg-electric px-2 py-0.5 font-semibold text-screen">
          {lang === "ar" ? offer.tagAr : offer.tagEn}
        </span>
        <CarShape shape="suv" />
      </div>
    </div>
  );
}

const previews: Record<ScreenSection, (props: PreviewProps) => ReactNode> = {
  cars: CarsPreview,
  finance: FinancePreview,
  reception: ReceptionPreview,
  offers: OffersPreview,
};

function SectionCard({
  section,
  stock,
  offers,
  onOpen,
}: PreviewProps & {
  section: ScreenSection;
  onOpen: () => void;
}) {
  const { lang } = useI18n();
  const other = lang === "ar" ? "en" : "ar";
  const text = sectionText[section];
  const Preview = previews[section];
  return (
    <section className="screen-card grid content-between gap-3 rounded-2xl bg-panel/80 p-4">
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-panel-line bg-screen/50 text-electric">
          <Icon name={section} className="size-8" />
        </span>
        <div>
          <h2 className="text-xl leading-tight font-semibold">
            {text[lang].title}
            <span lang={other} className="block text-base font-medium">
              <bdi>{text[other].title}</bdi>
            </span>
          </h2>
          <p className="mt-1 text-sm text-slate-300">{text[lang].about}</p>
        </div>
        {showsSamples(section, { stock, offers }) && (
          <SampleTag className="ms-auto shrink-0 text-sm" />
        )}
      </header>
      <Preview stock={stock} offers={offers} />
      <button
        type="button"
        onClick={onOpen}
        className="mx-auto min-h-12 rounded-lg border border-electric bg-electric/20 px-6 font-semibold active:bg-electric/40"
      >
        {text[lang].action}
      </button>
    </section>
  );
}

function Ticker({ text }: { text: string }) {
  // Two identical halves, so the loop has no visible jump.
  return (
    <div className="overflow-hidden border-t border-panel-line bg-panel py-2.5">
      <p className="sr-only">{text}</p>
      <div
        aria-hidden="true"
        className="ticker flex w-max"
        style={{ animationDuration: `${Math.max(25, text.length / 4)}s` }}
      >
        {[0, 1].map((half) => (
          <span
            key={half}
            className="min-w-dvw shrink-0 px-10 whitespace-nowrap"
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

const localText = (content: ScreenContent, lang: "ar" | "en") =>
  lang === "ar"
    ? { welcome: content.welcomeAr, ticker: content.tickerAr }
    : { welcome: content.welcomeEn, ticker: content.tickerEn };

export function ScreenHome({
  dealer,
  device,
  stock,
  token,
  online,
}: {
  dealer: Dealership;
  device: OwnDevice;
  stock: InventorySummary;
  token: string;
  online: boolean;
}) {
  const { t, lang, localName } = useI18n();
  const [opened, setOpened] = useState<{
    section: ScreenSection;
    car: CatalogueCar | null;
  } | null>(null);

  const { sections } = device.content;
  // A section the admin has just hidden closes by itself.
  const section =
    opened && sections.includes(opened.section) ? opened.section : null;
  const SectionView = section && screenSectionViews[section];
  const close = () => setOpened(null);
  const { welcome, ticker } = localText(device.content, lang);

  return (
    <div data-screen className="screen-bg flex min-h-dvh flex-col text-white">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-8 pt-4 pb-3">
        <div className="flex items-center gap-4">
          {dealer.logoUrl && (
            <img
              src={dealer.logoUrl}
              alt=""
              className="size-20 rounded-full bg-white"
            />
          )}
          <div>
            <h1 className="text-3xl font-semibold">{localName(dealer)}</h1>
            <p className="text-lg text-electric">{welcome || t("tagline")}</p>
          </div>
        </div>
        <div className="grid justify-items-end gap-2 text-sm">
          <div className="flex items-center gap-2">
            <span className={`${box} flex min-h-10 items-center gap-2 px-3`}>
              <Icon name="pin" className="size-5 text-electric" />
              {localName(device.branch)}
            </span>
            <span className={`${box} flex min-h-10 items-center gap-2 px-3`}>
              <span
                className={`size-2.5 rounded-full ${online ? "bg-green-400" : "bg-amber-400"}`}
              />
              {t(online ? "online" : "offline")}
            </span>
            <LanguageButton className={`${box} px-3`} />
          </div>
          <p>
            {t("totalStock")}: {stock.total} <SampleTag className="ms-2" />
          </p>
        </div>
      </header>

      {section && SectionView ? (
        <main className="flex flex-1 flex-col px-8 pb-4">
          <section className="flex flex-1 flex-col gap-5 rounded-2xl border border-panel-line bg-panel/80 p-6">
            <header className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={close}
                className={`${box} min-h-12 px-6 font-semibold`}
              >
                {t("back")}
              </button>
              <h2 className="text-2xl font-semibold">
                {sectionText[section][lang].title}
              </h2>
              {showsSamples(section, {
                stock,
                offers: dealer.screenOffers,
              }) && <SampleTag className="ms-auto text-sm" />}
            </header>
            <SectionView
              key={section}
              token={token}
              offers={dealer.screenOffers}
              car={opened?.car ?? null}
              goTo={(next) =>
                sections.includes(next)
                  ? (car) => setOpened({ section: next, car })
                  : null
              }
              onClose={close}
            />
          </section>
        </main>
      ) : (
        <main
          className={`grid flex-1 gap-4 px-8 pb-4 ${sections.length > 1 ? "landscape:grid-cols-2" : ""}`}
        >
          {sections.map((name) => (
            <SectionCard
              key={name}
              section={name}
              stock={stock}
              offers={dealer.screenOffers}
              onOpen={() => {
                setOpened({ section: name, car: null });
                window.scrollTo(0, 0);
              }}
            />
          ))}
        </main>
      )}
      {ticker && <Ticker key={ticker} text={ticker} />}
      <p
        dir="ltr"
        className="bg-screen py-1.5 text-center text-xs text-slate-300"
      >
        Powered by TECHNO SALES DEVELOPER
      </p>
    </div>
  );
}
