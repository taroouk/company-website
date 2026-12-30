import {
  carCategories,
  leadBudgets,
  leadPurposes,
  leadTimings,
  type Branch,
  type CatalogueCar,
  type Color,
  type LeadReceipt,
  type ScreenOffers,
  type ScreenSection,
} from "@showroom/shared";
import { useEffect, useState, type ReactNode } from "react";
import { deviceApi, RequestError } from "../lib/api";
import { demoOffers } from "../lib/demoContent";
import { useI18n } from "../lib/i18n";
import { monthlyPayment } from "../lib/installment";
import { useLive } from "../lib/live";
import { Icon } from "./Icon";
import { useSubmit } from "./ui";

export const box = "rounded-xl border border-white/10 bg-white/5";
const primary =
  "accent min-h-12 rounded-xl px-7 font-bold transition-transform active:scale-95 disabled:opacity-50";
const secondary =
  "min-h-12 rounded-xl border border-electric/60 bg-electric/10 px-6 font-semibold transition-transform active:scale-95 active:bg-electric/30";
const chip = (on: boolean) =>
  `min-h-12 rounded-full border px-5 font-semibold transition-colors ${on ? "border-transparent bg-electric text-screen" : "border-white/15 bg-white/5"}`;
const input =
  "min-h-13 w-full rounded-xl border border-white/15 bg-screen/70 px-4 text-white focus:border-electric focus:ring-4 focus:ring-electric/25 focus:outline-none";

export function SampleTag({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  return (
    <strong
      className={`rounded bg-amber-300 px-2 py-0.5 font-semibold text-black ${className}`}
    >
      {t("sampleData")}
    </strong>
  );
}

interface SectionProps {
  token: string;
  offers: ScreenOffers | null;
  /** The car chosen in the inventory, if the customer came from there. */
  car: CatalogueCar | null;
  /** Null when this screen does not show that section. */
  goTo: (section: ScreenSection) => ((car: CatalogueCar | null) => void) | null;
  onClose: () => void;
}

/** Loads again when `version` changes, keeping what it has meanwhile. */
export function useScreenData<T>(
  token: string,
  path: string,
  version?: unknown,
) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    deviceApi<T>("GET", path, token).then(
      (loaded) => current && setData(loaded),
      (caught: unknown) =>
        current &&
        setError(caught instanceof RequestError ? caught.code : "internal"),
    );
    return () => {
      current = false;
    };
  }, [token, path, attempt, version]);
  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };
  useLive(() => setAttempt((n) => n + 1));
  return { data, error, retry };
}

function Waiting({
  error,
  retry,
}: {
  error: string | null;
  retry: () => void;
}) {
  const { t, errorText } = useI18n();
  if (!error) return <p>{t("loading")}</p>;
  return (
    <div className="grid justify-items-start gap-3">
      <p role="alert">{errorText(error)}</p>
      <button type="button" onClick={retry} className={secondary}>
        {t("retry")}
      </button>
    </div>
  );
}

function Money({ value }: { value: number }) {
  const { t } = useI18n();
  return (
    <span className="whitespace-nowrap">
      <bdi>{Math.round(value).toLocaleString("en-US")}</bdi> {t("egp")}
    </span>
  );
}

const carName = (car: CatalogueCar) =>
  `${car.make} ${car.model} ${car.name} ${car.year}`;

function Gallery({ ids }: { ids: string[] }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(ids[0]);
  return (
    <div className="grid gap-2">
      <img
        src={`/api/v1/photos/${shown}`}
        alt=""
        className="max-h-[52dvh] w-full rounded-2xl bg-screen/60 object-contain"
      />
      {ids.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {ids.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={`${t("photos")} ${i + 1}`}
              aria-pressed={id === shown}
              onClick={() => setShown(id)}
              className="shrink-0 rounded-md border-2 border-transparent aria-pressed:border-electric"
            >
              <img
                src={`/api/v1/photos/${id}`}
                alt=""
                className="h-16 w-24 rounded object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CarsSection({ token, goTo }: SectionProps) {
  const { t, localName } = useI18n();
  const cars = useScreenData<CatalogueCar[]>(token, "/inventory/catalogue");
  const branches = useScreenData<Branch[]>(token, "/branches");
  const colors = useScreenData<Color[]>(token, "/catalog/colors");
  const [category, setCategory] = useState<string | null>(null);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [picked, setSelected] = useState<CatalogueCar | null>(null);
  // The newest copy, as its photos or price may change while it is open.
  const selected =
    picked && (cars.data?.find((car) => car.id === picked.id) ?? picked);

  const failed = [cars, branches, colors].find((resource) => resource.error);
  if (failed || !cars.data || !branches.data || !colors.data) {
    return (
      <Waiting
        error={failed?.error ?? null}
        retry={() => {
          for (const resource of [cars, branches, colors]) {
            if (resource.error) resource.retry();
          }
        }}
      />
    );
  }

  const swatches = (car: CatalogueCar) =>
    colors.data!.filter((color) => car.colorIds.includes(color.id));

  if (selected) {
    const finance = goTo("finance");
    const reception = goTo("reception");
    const specs = [
      [t("engine"), selected.engine],
      [t("transmission"), selected.transmission],
      [t("horsepower"), selected.horsepower],
      [t("topSpeedKmh"), selected.topSpeedKmh],
      [t("warrantyYears"), selected.warrantyYears],
      [t("warrantyKm"), selected.warrantyKm?.toLocaleString("en-US")],
    ].filter(([, value]) => value != null);
    return (
      <div className="rise grid content-start gap-5">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className={`${secondary} justify-self-start`}
        >
          {t("allCars")}
        </button>
        <div
          className={`grid content-start items-start gap-6 ${selected.photoIds.length ? "landscape:grid-cols-[1.15fr_1fr]" : ""}`}
        >
          {selected.photoIds.length > 0 && (
            <Gallery key={selected.id} ids={selected.photoIds} />
          )}
          <div className="grid content-start gap-5">
            <div>
              <h3 className="text-3xl font-bold">
                <bdi>{carName(selected)}</bdi>
              </h3>
              <p className="mt-2 text-xl">
                {t(`condition_${selected.condition}`)} · {t("priceFrom")}{" "}
                <strong className="text-3xl font-bold text-electric">
                  <Money value={selected.priceFrom} />
                </strong>
                {selected.isSample && <SampleTag className="ms-3 text-sm" />}
              </p>
            </div>
            {specs.length > 0 && (
              <dl className="grid grid-cols-2 gap-3 landscape:grid-cols-3">
                {specs.map(([label, value]) => (
                  <div key={label} className={`${box} p-3`}>
                    <dt className="text-sm text-slate-300">{label}</dt>
                    <dd className="font-semibold">
                      <bdi>{value}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div>
              <h4 className="mb-2 font-semibold">{t("availableColors")}</h4>
              <ul className="flex flex-wrap gap-4">
                {swatches(selected).map((color) => (
                  <li key={color.id} className="flex items-center gap-2">
                    <span
                      style={{ background: color.hex }}
                      className="size-6 rounded-full border border-white/60"
                    />
                    {localName(color)}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="mb-2 font-semibold">{t("availableAt")}</h4>
              <ul className="flex flex-wrap gap-3">
                {branches.data
                  .filter((branch) => selected.branches[branch.id])
                  .map((branch) => (
                    <li key={branch.id} className={`${box} px-4 py-2`}>
                      {localName(branch)}: {selected.branches[branch.id]}
                    </li>
                  ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-3">
              {reception && (
                <button
                  type="button"
                  onClick={() => reception(selected)}
                  className={primary}
                >
                  {t("interested")}
                </button>
              )}
              {finance && (
                <button
                  type="button"
                  onClick={() => finance(selected)}
                  className={secondary}
                >
                  {t("calculate")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const shown = cars.data.filter(
    (car) =>
      (!category || car.category === category) &&
      (!branchId || car.branches[branchId]),
  );
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {[null, ...carCategories].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={category === value}
            onClick={() => setCategory(value)}
            className={chip(category === value)}
          >
            {value ? t(`category_${value}`) : t("all")}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[null, ...branches.data].map((branch) => (
          <button
            key={branch?.id ?? ""}
            type="button"
            aria-pressed={branchId === (branch?.id ?? null)}
            onClick={() => setBranchId(branch?.id ?? null)}
            className={chip(branchId === (branch?.id ?? null))}
          >
            {branch ? localName(branch) : t("noBranch")}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p>{t("noCars")}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 landscape:grid-cols-3">
        {shown.map((car, i) => (
          <li
            key={car.id}
            className="rise"
            style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}
          >
            <button
              type="button"
              onClick={() => setSelected(car)}
              className="glass grid h-full w-full content-start overflow-hidden rounded-2xl text-start transition-transform active:scale-[0.98]"
            >
              <span className="relative grid aspect-video w-full place-items-center bg-screen/60 text-white/20">
                {car.photoIds[0] ? (
                  <img
                    src={`/api/v1/photos/${car.photoIds[0]}`}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover"
                  />
                ) : (
                  <Icon name="cars" className="size-20" />
                )}
                <span className="absolute start-3 top-3 rounded-full bg-screen/80 px-3 py-1 text-sm font-semibold text-white">
                  {t(`condition_${car.condition}`)}
                </span>
              </span>
              <span className="grid gap-2 p-4">
                <bdi className="text-xl font-bold">
                  {car.make} {car.model}
                </bdi>
                <span className="text-sm text-slate-300">
                  <bdi>
                    {car.name} {car.year}
                  </bdi>
                </span>
                <span className="flex items-end justify-between gap-3">
                  <span>
                    <span className="block text-sm text-slate-400">
                      {t("priceFrom")}
                    </span>
                    <strong className="text-xl font-bold text-electric">
                      <Money value={car.priceFrom} />
                    </strong>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {swatches(car).map((color) => (
                      <span
                        key={color.id}
                        style={{ background: color.hex }}
                        className="size-4 rounded-full border border-white/60"
                      />
                    ))}
                  </span>
                </span>
                {car.isSample && (
                  <SampleTag className="justify-self-start text-xs" />
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Slider({
  label,
  ...props
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-2 text-lg">
      {label}
      <input
        type="range"
        {...props}
        onChange={(event) => props.onChange(Number(event.target.value))}
        className="h-10 w-full accent-electric"
      />
    </label>
  );
}

const longestPeriod = 84;

function FinanceSection({ token, offers, car, goTo }: SectionProps) {
  const { t, lang } = useI18n();
  const cars = useScreenData<CatalogueCar[]>(token, "/inventory/catalogue");
  const start = offers ?? demoOffers;
  const [carId, setCarId] = useState(car?.id ?? "");
  const [typed, setTyped] = useState("");
  const [down, setDown] = useState(start.downPaymentPercent);
  const [months, setMonths] = useState(start.months);

  const chosen = cars.data?.find((item) => item.id === carId) ?? null;
  const price = chosen?.financePriceFrom ?? Number(typed);
  const downPayment = (price * down) / 100;
  const reception = goTo("reception");

  return (
    <div className="grid gap-6 landscape:grid-cols-2">
      <div className={`${box} grid content-start gap-5 p-5`}>
        {cars.error && <Waiting error={cars.error} retry={cars.retry} />}
        <label className="grid gap-2 text-lg">
          {t("car")}
          <select
            value={carId}
            onChange={(event) => setCarId(event.target.value)}
            className={input}
          >
            <option value="">{t("enterPrice")}</option>
            {cars.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {carName(item)} ({t(`condition_${item.condition}`)})
              </option>
            ))}
          </select>
        </label>
        {!carId && (
          <label className="grid gap-2 text-lg">
            {t("carPrice")}
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={999_999_999}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              className={input}
            />
          </label>
        )}
        <Slider
          label={`${t("downPayment")}: ${down}%`}
          value={down}
          min={0}
          max={100}
          onChange={setDown}
        />
        <Slider
          label={`${t("months")}: ${months}`}
          value={months}
          min={1}
          max={Math.max(longestPeriod, start.months)}
          onChange={setMonths}
        />
      </div>
      <div className="grid content-start gap-4">
        {price > 0 ? (
          <dl className="grid grid-cols-3 gap-3">
            {[
              [t("carPrice"), price],
              [t("downPaymentAmount"), downPayment],
              [t("financed"), price - downPayment],
            ].map(([label, value]) => (
              <div key={label} className={`${box} p-3`}>
                <dt className="text-sm text-slate-300">{label}</dt>
                <dd className="font-semibold">
                  <Money value={Number(value)} />
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={`${box} p-4`}>{t("choosePrice")}</p>
        )}
        {!start.plans.length && <p className={`${box} p-4`}>{t("noPlans")}</p>}
        <ul className="grid gap-3">
          {start.plans.map((plan, i) => (
            <li
              key={i}
              className={`${box} flex flex-wrap items-center justify-between gap-3 p-4`}
            >
              <div>
                <strong className="block text-lg font-semibold">
                  {lang === "ar" ? plan.nameAr : plan.nameEn}
                </strong>
                <span className="text-sm text-slate-300">
                  {lang === "ar" ? plan.termsAr : plan.termsEn}
                </span>
              </div>
              {price > 0 &&
                // Offers saved before rates existed have none.
                (plan.annualRatePercent == null ? (
                  <span>{t("askSales")}</span>
                ) : (
                  <span className="text-end">
                    <strong className="block text-3xl font-bold text-electric">
                      <Money
                        value={monthlyPayment(
                          price - downPayment,
                          plan.annualRatePercent,
                          months,
                        )}
                      />
                    </strong>
                    <span className="text-sm">
                      {t("perMonth")} · {t("rate")} {plan.annualRatePercent}%
                    </span>
                  </span>
                ))}
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-300">{t("estimateOnly")}</p>
        {reception && (
          <button
            type="button"
            onClick={() => reception(chosen)}
            className={`${primary} justify-self-start`}
          >
            {t("interested")}
          </button>
        )}
      </div>
    </div>
  );
}

function Choices<T extends string>({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: { value: T; label: string }[];
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-lg font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-3">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-13 min-w-32 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 px-6 font-semibold transition-colors has-checked:border-transparent has-checked:bg-electric has-checked:text-screen has-focus-visible:outline-2"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              required
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ReceptionSection({ token, car, onClose }: SectionProps) {
  const { t, errorText } = useI18n();
  const [receipt, setReceipt] = useState<LeadReceipt | null>(null);
  const [purpose, setPurpose] = useState("");
  const { busy, error, onSubmit } = useSubmit(async (form) => {
    setReceipt(
      await deviceApi<LeadReceipt>("POST", "/leads", token, {
        ...Object.fromEntries(form),
        trimId: car?.trimId ?? null,
        downPayment: form.get("downPayment")
          ? Number(form.get("downPayment"))
          : null,
      }),
    );
  });

  if (receipt) {
    return (
      <div
        role="status"
        className="rise grid flex-1 content-center justify-items-center gap-5 py-10 text-center"
      >
        <span className="accent grid size-24 place-items-center rounded-full">
          <Icon name="check" className="size-14" />
        </span>
        <h3 className="text-3xl font-semibold">{t("registered")}</h3>
        <p className="text-xl">
          {receipt.salesperson ? (
            <>
              {t("yourSalesperson")}{" "}
              <strong className="font-semibold text-electric">
                <bdi>{receipt.salesperson}</bdi>
              </strong>
            </>
          ) : (
            t("receptionWillHelp")
          )}
        </p>
        <button type="button" onClick={onClose} className={primary}>
          {t("done")}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      onChange={(event) => {
        const field = event.target as Element as HTMLInputElement;
        if (field.name === "purpose") setPurpose(field.value);
      }}
      autoComplete="off"
      className="rise mx-auto grid w-full max-w-5xl gap-5"
    >
      {car && (
        <p className="text-lg">
          {t("interestedIn")}:{" "}
          <strong className="font-semibold">
            <bdi>{carName(car)}</bdi>
          </strong>
        </p>
      )}
      <div className="grid gap-4 landscape:grid-cols-2">
        <label className="grid gap-2 text-lg">
          {t("name")}
          <input name="name" maxLength={120} required className={input} />
        </label>
        <label className="grid gap-2 text-lg">
          {t("phone")}
          <input
            name="phone"
            type="tel"
            dir="ltr"
            minLength={7}
            maxLength={20}
            required
            aria-invalid={error?.fields.phone ? true : undefined}
            className={`${input} aria-invalid:border-amber-300`}
          />
        </label>
      </div>
      {!car && (
        <Choices
          name="category"
          label={t("requestedType")}
          options={carCategories.map((value) => ({
            value,
            label: t(`category_${value}`),
          }))}
        />
      )}
      <Choices
        name="purpose"
        label={t("purpose")}
        options={leadPurposes.map((value) => ({
          value,
          label: t(`purpose_${value}`),
        }))}
      />
      {purpose === "finance" && (
        <label className="grid gap-2 text-lg">
          {t("downPaymentOptional")}
          <input
            name="downPayment"
            type="number"
            inputMode="numeric"
            min={0}
            max={2_000_000_000}
            className={input}
          />
        </label>
      )}
      <Choices
        name="budget"
        label={t("budget")}
        options={leadBudgets.map((value) => ({
          value,
          label: t(`budget_${value}`),
        }))}
      />
      <Choices
        name="timing"
        label={t("timing")}
        options={leadTimings.map((value) => ({
          value,
          label: t(`timing_${value}`),
        }))}
      />
      {error && (
        <p role="alert" className="font-semibold text-amber-300">
          {errorText(error.fields.phone ? "invalid_phone" : error.code)}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className={primary}>
          {t("register")}
        </button>
        <p className="text-sm text-slate-300">{t("phoneUse")}</p>
      </div>
    </form>
  );
}

function OffersSection({ offers, goTo }: SectionProps) {
  const { t, lang } = useI18n();
  const { offer, plans } = offers ?? demoOffers;
  const finance = goTo("finance");
  const reception = goTo("reception");
  return (
    <div className="grid gap-5">
      {offer ? (
        <article className="rise grid justify-items-start gap-4 rounded-2xl border border-electric/30 bg-linear-to-br from-electric/25 to-transparent p-8">
          <span className="rounded bg-electric px-3 py-1 font-semibold text-screen">
            {lang === "ar" ? offer.tagAr : offer.tagEn}
          </span>
          <h3 className="text-4xl font-bold">
            {lang === "ar" ? offer.titleAr : offer.titleEn}
          </h3>
          <p className="text-xl">
            {lang === "ar" ? offer.termsAr : offer.termsEn}
          </p>
        </article>
      ) : (
        <p className={`${box} p-6 text-lg`}>{t("noOffers")}</p>
      )}
      {plans.length > 0 && (
        <ul className="grid gap-3 landscape:grid-cols-3">
          {plans.map((plan, i) => (
            <li key={i} className={`${box} p-4`}>
              <strong className="block text-lg font-semibold">
                {lang === "ar" ? plan.nameAr : plan.nameEn}
              </strong>
              {lang === "ar" ? plan.termsAr : plan.termsEn}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        {reception && (
          <button
            type="button"
            onClick={() => reception(null)}
            className={primary}
          >
            {t("interested")}
          </button>
        )}
        {finance && (
          <button
            type="button"
            onClick={() => finance(null)}
            className={secondary}
          >
            {t("calculate")}
          </button>
        )}
      </div>
    </div>
  );
}

export const screenSectionViews: Record<
  ScreenSection,
  (props: SectionProps) => ReactNode
> = {
  cars: CarsSection,
  finance: FinanceSection,
  reception: ReceptionSection,
  offers: OffersSection,
};
