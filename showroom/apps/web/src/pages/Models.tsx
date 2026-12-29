import { carCategories, type Trim } from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  Field,
  FormDialog,
  PageHeader,
  SelectField,
  Table,
} from "../components/ui";
import { api } from "../lib/api";
import { numberOrNull } from "../lib/form";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

export function Models() {
  const { t } = useI18n();
  const { data, error, reload } = useResource<Trim[]>("/catalog/trims");
  const [editing, setEditing] = useState<Trim | "new" | null>(null);
  const trim = editing === "new" ? null : editing;

  const save = async (form: FormData) => {
    const body = {
      make: form.get("make"),
      model: form.get("model"),
      name: form.get("name"),
      year: Number(form.get("year")),
      category: form.get("category"),
      engine: form.get("engine") || null,
      transmission: form.get("transmission") || null,
      horsepower: numberOrNull(form, "horsepower"),
      topSpeedKmh: numberOrNull(form, "topSpeedKmh"),
      warrantyYears: numberOrNull(form, "warrantyYears"),
      warrantyKm: numberOrNull(form, "warrantyKm"),
    };
    await (trim
      ? api("PATCH", `/catalog/trims/${trim.id}`, body)
      : api("POST", "/catalog/trims", body));
    setEditing(null);
    reload();
  };

  return (
    <>
      <PageHeader
        title={t("models")}
        action={<Button onClick={() => setEditing("new")}>{t("add")}</Button>}
      />
      <Table
        rows={data}
        error={error}
        onRetry={reload}
        columns={[
          { label: t("make"), cell: (m) => m.make },
          { label: t("model"), cell: (m) => <bdi>{m.model}</bdi> },
          { label: t("trim"), cell: (m) => <bdi>{m.name}</bdi> },
          { label: t("year"), cell: (m) => m.year },
          { label: t("category"), cell: (m) => t(`category_${m.category}`) },
          {
            label: t("edit"),
            cell: (m) => (
              <Button variant="secondary" onClick={() => setEditing(m)}>
                {t("edit")}
              </Button>
            ),
          },
        ]}
      />
      {editing && (
        <FormDialog
          title={`${t(trim ? "edit" : "add")} — ${t("model")}`}
          onClose={() => setEditing(null)}
          action={save}
        >
          {(fieldError) => (
            <div className="grid grid-cols-2 gap-4">
              {(["make", "model", "name"] as const).map((name) => (
                <Field
                  key={name}
                  label={t(name === "name" ? "trim" : name)}
                  name={name}
                  dir="auto"
                  defaultValue={trim?.[name]}
                  error={fieldError(name)}
                  maxLength={80}
                  required
                />
              ))}
              <Field
                label={t("year")}
                name="year"
                type="number"
                min={1950}
                max={2100}
                defaultValue={trim?.year ?? new Date().getFullYear()}
                error={fieldError("year")}
                required
              />
              <SelectField
                label={t("category")}
                name="category"
                defaultValue={trim?.category}
                options={carCategories.map((c) => ({
                  value: c,
                  label: t(`category_${c}`),
                }))}
              />
              {(["engine", "transmission"] as const).map((name) => (
                <Field
                  key={name}
                  label={t(name)}
                  name={name}
                  dir="auto"
                  defaultValue={trim?.[name] ?? ""}
                  error={fieldError(name)}
                  maxLength={120}
                />
              ))}
              {(
                [
                  "horsepower",
                  "topSpeedKmh",
                  "warrantyYears",
                  "warrantyKm",
                ] as const
              ).map((name) => (
                <Field
                  key={name}
                  label={t(name)}
                  name={name}
                  type="number"
                  min={name.startsWith("warranty") ? 0 : 1}
                  defaultValue={trim?.[name] ?? ""}
                  error={fieldError(name)}
                />
              ))}
            </div>
          )}
        </FormDialog>
      )}
    </>
  );
}
