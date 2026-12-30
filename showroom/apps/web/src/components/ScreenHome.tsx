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
import { useEffect, useState, type ReactNode } from "react";
import { demoOffers } from "../lib/demoContent";
import { useI18n } from "../lib/i18n";
import { Icon } from "./Icon";
import {
  box,
  SampleTag,
  screenSectionViews,
  useScreenData,
} from "./ScreenSections";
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

function CarsPreview({ stock, token }: PreviewProps) {
  const { t, lang, localName } = useI18n();
  const cars = useScreenData<CatalogueCar[]>(
    token,
    "/inventory/catalogue",
    stock,
  );
  const pictured = (cars.data ?? []).filter((c) => c.photoIds[0]).slice(0, 3);
  const branches = stock.byBranch.filter((branch) => branch.count > 0);
  return (
    <>
      <ul className="grid grid-cols-4 gap-2 text-center text-sm">
        {carCategories.map((category) => (
          <li
            key={category}
            className="rounded-lg border border-white/10 bg-white/5 py-1.5"
          >
            {t(`category_${category}`)}: {stock.byCategory[category]}
          </li>
        ))}
      </ul>
      {pictured.length ? (
        <ul className="grid grid-cols-3 gap-3 text-sm">
          {pictured.map((car) => (
            <li key={car.id} className="relative overflow-hidden rounded-xl">
              <img
                src={`/api/v1/photos/${car.photoIds[0]}`}
                alt=""
                className="h-24 w-full object-cover"
              />
              <bdi className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-screen to-transparent px-2 pt-5 pb-1 text-center font-semibold">
                {car.make} {car.model}
              </bdi>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-3 gap-3 text-center text-sm">
          {branches.map((branch, i) => (
            <li key={branch.id} className={`${box} px-2 pt-2 pb-1.5`}>
              <CarShape shape={branchShapes[i % branchShapes.length]!} />
              {localName(branch)}: {branch.count}{" "}
              {lang === "ar" ? "سيارة" : "cars"}
            </li>
          ))}
        </ul>
      )}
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
  token: string;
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
            <div className="mt-2 h-2 rounded-full bg-white/10">
              <div
                style={{ width: `${slider.percent}%` }}
                className="h-full rounded-full bg-linear-to-r from-brand-500 to-electric"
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
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-electric text-screen">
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
  token,
  stock,
  offers,
  order,
  onOpen,
}: PreviewProps & {
  section: ScreenSection;
  order: number;
  onOpen: () => void;
}) {
  const { lang } = useI18n();
  const other = lang === "ar" ? "en" : "ar";
  const text = sectionText[section];
  const Preview = previews[section];
  return (
    <section
      className="screen-card glass rise grid content-between gap-3 rounded-3xl p-5"
      style={{ animationDelay: `${order * 90}ms` }}
    >
      <header className="flex items-start gap-4">
        <span className="accent grid size-13 shrink-0 place-items-center rounded-2xl">
          <Icon name={section} className="size-8" />
        </span>
        <div>
          <h2 className="text-xl leading-tight font-bold">
            {text[lang].title}
            <span
              lang={other}
              className="block text-sm font-medium text-electric"
            >
              <bdi>{text[other].title}</bdi>
            </span>
          </h2>
          <p className="mt-1 text-sm text-slate-300">{text[lang].about}</p>
        </div>
        {showsSamples(section, { token, stock, offers }) && (
          <SampleTag className="ms-auto shrink-0 text-sm" />
        )}
      </header>
      <Preview token={token} stock={stock} offers={offers} />
      <button
        type="button"
        onClick={onOpen}
        className="accent mx-auto flex min-h-12 w-full max-w-xs items-center justify-center gap-3 rounded-xl px-6 font-bold transition-transform active:scale-95"
      >
        {text[lang].action}
        <Icon name="arrow" className="size-5 rtl:-scale-x-100" />
      </button>
    </section>
  );
}

function Clock() {
  const { lang } = useI18n();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time
      dateTime={now.toISOString()}
      className={`${box} flex min-h-10 items-center px-3 font-bold tabular-nums`}
    >
      {now.toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })}
    </time>
  );
}

function Ticker({ text }: { text: string }) {
  // Two identical halves, so the loop has no visible jump.
  return (
    <div className="overflow-hidden border-y border-electric/30 bg-electric/10 py-2.5 font-semibold">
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
              className="size-20 rounded-2xl bg-white object-contain p-1.5"
            />
          )}
          <div>
            <h1 className="text-3xl font-bold">{localName(dealer)}</h1>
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
            <Clock />
            <LanguageButton className={`${box} px-3`} />
          </div>
          <p>
            {t("totalStock")}: {stock.total}{" "}
            {stock.hasSamples && <SampleTag className="ms-2" />}
          </p>
        </div>
      </header>

      {section && SectionView ? (
        <main className="flex flex-1 flex-col px-8 pb-4">
          <section className="screen-card glass rise flex flex-1 flex-col gap-5 rounded-3xl p-6">
            <header className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={close}
                className={`${box} flex min-h-12 items-center gap-2 px-6 font-semibold active:scale-95`}
              >
                <Icon name="arrow" className="size-5 ltr:-scale-x-100" />
                {t("back")}
              </button>
              <span className="accent grid size-12 place-items-center rounded-xl">
                <Icon name={section} className="size-7" />
              </span>
              <h2 className="text-2xl font-bold">
                {sectionText[section][lang].title}
              </h2>
              {showsSamples(section, {
                token,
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
          {sections.map((name, order) => (
            <SectionCard
              key={name}
              order={order}
              token={token}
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
