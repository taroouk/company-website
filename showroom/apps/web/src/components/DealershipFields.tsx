import { Field } from "./ui";
import { useI18n, type Key } from "../lib/i18n";

/** Used by the public sign-up page and by Techno when it adds a dealership. */
export function DealershipFields({
  fieldError,
}: {
  fieldError: (name: string) => string | undefined;
}) {
  const { t } = useI18n();
  const fields: [string, Key, Record<string, unknown>?][] = [
    ["nameAr", "dealershipNameAr", { dir: "rtl" }],
    ["nameEn", "dealershipNameEn", { dir: "ltr" }],
    ["phone", "phone", { type: "tel", dir: "ltr", maxLength: 20 }],
    ["branchNameAr", "branchNameAr", { dir: "rtl" }],
    ["branchNameEn", "branchNameEn", { dir: "ltr" }],
    ["fullName", "ownerName"],
    ["email", "email", { type: "email", dir: "ltr", autoComplete: "email" }],
    [
      "password",
      "password",
      {
        type: "password",
        dir: "ltr",
        minLength: 10,
        maxLength: 200,
        autoComplete: "new-password",
      },
    ],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(([name, label, props]) => (
        <Field
          key={name}
          name={name}
          label={t(label)}
          hint={name === "password" ? t("passwordHint") : undefined}
          error={fieldError(name)}
          maxLength={120}
          required
          {...props}
        />
      ))}
    </div>
  );
}
