import type { Dealership, ScreenOffers } from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  ErrorNote,
  Field,
  PageHeader,
  useSubmit,
} from "../components/ui";
import { api } from "../lib/api";
import { numberOrNull } from "../lib/form";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

const planFields = [
  ["nameAr", "planNameAr"],
  ["nameEn", "planNameEn"],
  ["termsAr", "termsAr"],
  ["termsEn", "termsEn"],
] as const;
const offerFields = [
  ["tagAr", "tagAr"],
  ["tagEn", "tagEn"],
  ["titleAr", "titleAr"],
  ["titleEn", "titleEn"],
  ["termsAr", "termsAr"],
  ["termsEn", "termsEn"],
] as const;
const planSlots = [0, 1, 2];

/** Null when every box in the group is empty. */
function readGroup(form: FormData, prefix: string, names: readonly string[]) {
  const values = names.map((name) => [
    name,
    String(form.get(`${prefix}.${name}`)).trim(),
  ]);
  return values.some(([, value]) => value) ? Object.fromEntries(values) : null;
}

function OffersForm({ current }: { current: ScreenOffers | null }) {
  const { t, errorText } = useI18n();
  const [saved, setSaved] = useState(false);
  const [slots, setSlots] = useState(planSlots);

  const { busy, error, onSubmit } = useSubmit(async (form) => {
    const plans = planSlots.map((slot) => {
      const plan = readGroup(form, `plan${slot}`, [
        ...planFields.map(([name]) => name),
        "annualRatePercent",
      ]);
      return (
        plan && {
          ...plan,
          annualRatePercent: numberOrNull(
            form,
            `plan${slot}.annualRatePercent`,
          ),
        }
      );
    });
    // Errors come back by position among the plans that were sent.
    setSlots(planSlots.filter((slot) => plans[slot]));
    await api("PATCH", "/dealership", {
      screenOffers: {
        downPaymentPercent: Number(form.get("downPaymentPercent")),
        months: Number(form.get("months")),
        plans: plans.filter((plan) => plan !== null),
        offer: readGroup(
          form,
          "offer",
          offerFields.map(([name]) => name),
        ),
      },
    });
    setSaved(true);
  });
  const fieldError = (path: string) =>
    error?.fields[`screenOffers.${path}`] ? t("field_invalid") : undefined;

  const direction = (name: string) => (name.endsWith("Ar") ? "rtl" : "ltr");
  return (
    <form
      onSubmit={onSubmit}
      onChange={() => setSaved(false)}
      className="grid max-w-3xl gap-6"
    >
      {!current && !saved && <p>{t("screenOffersUnset")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t("downPayment")}
          name="downPaymentPercent"
          type="number"
          min={0}
          max={100}
          defaultValue={current?.downPaymentPercent}
          error={fieldError("downPaymentPercent")}
          required
        />
        <Field
          label={t("months")}
          name="months"
          type="number"
          min={1}
          max={120}
          defaultValue={current?.months}
          error={fieldError("months")}
          required
        />
      </div>
      <p className="text-sm text-neutral-600">{t("planHint")}</p>
      {planSlots.map((slot) => (
        <fieldset
          key={slot}
          className="grid gap-4 rounded-lg border border-neutral-200 p-4 sm:grid-cols-2"
        >
          <legend className="px-2 font-semibold">
            {t("plan")} {slot + 1}
          </legend>
          {planFields.map(([name, label]) => (
            <Field
              key={name}
              label={t(label)}
              name={`plan${slot}.${name}`}
              dir={direction(name)}
              maxLength={name.startsWith("name") ? 60 : 160}
              defaultValue={current?.plans[slot]?.[name]}
              error={
                slots.includes(slot)
                  ? fieldError(`plans.${slots.indexOf(slot)}.${name}`)
                  : undefined
              }
            />
          ))}
          <div className="sm:col-span-2">
            <Field
              label={t("annualRate")}
              hint={t("annualRateHint")}
              name={`plan${slot}.annualRatePercent`}
              type="number"
              min={0}
              max={100}
              step="any"
              defaultValue={current?.plans[slot]?.annualRatePercent ?? ""}
              error={
                slots.includes(slot)
                  ? fieldError(`plans.${slots.indexOf(slot)}.annualRatePercent`)
                  : undefined
              }
            />
          </div>
        </fieldset>
      ))}
      <fieldset className="grid gap-4 rounded-lg border border-neutral-200 p-4 sm:grid-cols-2">
        <legend className="px-2 font-semibold">{t("offers")}</legend>
        <p className="text-sm text-neutral-600 sm:col-span-2">
          {t("offerHint")}
        </p>
        {offerFields.map(([name, label]) => (
          <Field
            key={name}
            label={t(label)}
            name={`offer.${name}`}
            dir={direction(name)}
            maxLength={name.startsWith("tag") ? 60 : 160}
            defaultValue={current?.offer?.[name]}
            error={fieldError(`offer.${name}`)}
          />
        ))}
      </fieldset>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={busy}>
          {t("save")}
        </Button>
        {saved && <span role="status">{t("saved")}</span>}
        {error && <ErrorNote>{errorText(error.code)}</ErrorNote>}
      </div>
    </form>
  );
}

export function Offers() {
  const { t, errorText } = useI18n();
  const { data, error } = useResource<Dealership>("/dealership");
  return (
    <>
      <PageHeader title={t("screenOffers")} />
      {error && <ErrorNote>{errorText(error)}</ErrorNote>}
      {data && <OffersForm current={data.screenOffers} />}
    </>
  );
}
