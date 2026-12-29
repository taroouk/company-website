import type { Dealership, SetupProgress } from "@showroom/shared";
import { useState } from "react";
import { Link } from "react-router";
import {
  Button,
  ErrorNote,
  Field,
  PageHeader,
  useSubmit,
} from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

/** The owner's own details, and what is still missing before screens look right. */
export function Showroom({
  dealer,
  onChange,
}: {
  dealer: Dealership | undefined;
  onChange: () => void;
}) {
  const { t, errorText } = useI18n();
  const setup = useResource<SetupProgress>("/dealership/setup");
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, error, onSubmit } = useSubmit(async (form) => {
    setSaved(false);
    await api("PATCH", "/dealership", Object.fromEntries(form));
    setSaved(true);
    onChange();
  });

  const upload = async (file: File) => {
    setProblem(null);
    if (file.size > 5 * 1024 * 1024) return setProblem("invalid_image");
    try {
      await api("POST", "/dealership/logo", file);
      onChange();
      setup.reload();
    } catch (caught) {
      setProblem(caught instanceof RequestError ? caught.code : "internal");
    }
  };

  const p = setup.data;
  const steps = p && [
    { done: p.hasLogo, label: t("stepLogo"), to: "/showroom" },
    {
      done: p.branches > 1,
      label: t("stepBranches"),
      to: "/branches",
      optional: true,
    },
    { done: p.staff > 0, label: t("stepStaff"), to: "/users" },
    { done: p.cars > 0, label: t("stepCars"), to: "/inventory" },
    { done: p.hasOffers, label: t("stepOffers"), to: "/offers" },
    { done: p.screens > 0, label: t("stepScreens"), to: "/devices" },
  ];

  return (
    <div className="max-w-xl">
      <PageHeader title={t("myShowroom")} />
      {steps && (
        <section className="mb-8 rounded-lg border border-neutral-200 p-4">
          <h2 className="mb-3 font-semibold">{t("gettingStarted")}</h2>
          <ol className="grid gap-2">
            {steps.map((step) => (
              <li key={step.label} className="flex items-center gap-3">
                <span
                  aria-label={step.done ? t("done") : undefined}
                  className={`grid size-6 shrink-0 place-items-center rounded-full border border-black text-sm ${step.done ? "bg-black text-white" : ""}`}
                >
                  {step.done && "✓"}
                </span>
                <Link
                  to={step.to}
                  className="min-h-10 content-center underline underline-offset-4"
                >
                  {step.label}
                </Link>
                {step.optional && (
                  <span className="text-sm text-neutral-600">
                    {t("optional")}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      {dealer && (
        <>
          <form onSubmit={onSubmit} className="mb-8 grid gap-4">
            <Field
              label={t("dealershipNameAr")}
              name="nameAr"
              defaultValue={dealer.nameAr}
              maxLength={120}
              required
            />
            <Field
              label={t("dealershipNameEn")}
              name="nameEn"
              dir="ltr"
              defaultValue={dealer.nameEn}
              maxLength={120}
              required
            />
            {error && <ErrorNote>{errorText(error.code)}</ErrorNote>}
            {saved && <p role="status">{t("saved")}</p>}
            <Button
              type="submit"
              disabled={busy}
              className="justify-self-start"
            >
              {t("save")}
            </Button>
          </form>
          <h2 className="mb-3 font-semibold">{t("logo")}</h2>
          {dealer.logoUrl && (
            <img
              src={dealer.logoUrl}
              alt=""
              className="mb-3 size-24 object-contain"
            />
          )}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label={t("logo")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <p className="mt-2 text-sm text-neutral-600">{t("imageHint")}</p>
          {problem && <ErrorNote>{errorText(problem)}</ErrorNote>}
        </>
      )}
    </div>
  );
}
