import {
  carCategories,
  leadBudgets,
  leadPurposes,
  leadTimings,
  type Branch,
  type Salesperson,
  type Trim,
} from "@showroom/shared";
import { useState } from "react";
import { api } from "../lib/api";
import { numberOrNull } from "../lib/form";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";
import { Field, FormDialog, SelectField } from "./ui";

/** For a customer reception or an admin serves themselves. */
export function AddCustomer({
  branches,
  salespeople,
  chooseBranch,
  onClose,
  onAdded,
}: {
  branches: Branch[];
  salespeople: Salesperson[];
  /** Admins work across branches; reception only adds to its own. */
  chooseBranch: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t, localName } = useI18n();
  const trims = useResource<Trim[]>("/catalog/trims").data ?? [];
  const [branchId, setBranchId] = useState("");
  const [trimId, setTrimId] = useState("");
  const branch = chooseBranch
    ? branchId || branches[0]?.id
    : salespeople[0]?.branchId;

  return (
    <FormDialog
      title={t("addCustomer")}
      onClose={onClose}
      action={async (form) => {
        await api("POST", "/leads", {
          name: form.get("name"),
          phone: form.get("phone"),
          purpose: form.get("purpose"),
          budget: form.get("budget"),
          timing: form.get("timing"),
          trimId: trimId || null,
          category: trimId ? null : form.get("category"),
          downPayment: numberOrNull(form, "downPayment"),
          ...(chooseBranch && { branchId: branch }),
          ...(form.get("assignedTo") && {
            assignedTo: form.get("assignedTo"),
          }),
        });
        onAdded();
      }}
    >
      {(fieldError) => (
        <>
          <Field label={t("name")} name="name" maxLength={120} required />
          <Field
            label={t("phone")}
            name="phone"
            type="tel"
            dir="ltr"
            autoComplete="off"
            maxLength={20}
            error={fieldError("phone")}
            required
          />
          <SelectField
            label={t("car")}
            value={trimId}
            onChange={(event) => setTrimId(event.target.value)}
            options={[
              { value: "", label: t("noSpecificCar") },
              ...trims.map((trim) => ({
                value: trim.id,
                label: `${trim.make} ${trim.model} ${trim.name} ${trim.year}`,
              })),
            ]}
          />
          <div className="grid grid-cols-2 gap-4">
            {!trimId && (
              <SelectField
                label={t("requestedType")}
                name="category"
                options={carCategories.map((value) => ({
                  value,
                  label: t(`category_${value}`),
                }))}
              />
            )}
            <SelectField
              label={t("purpose")}
              name="purpose"
              options={leadPurposes.map((value) => ({
                value,
                label: t(`purpose_${value}`),
              }))}
            />
            <SelectField
              label={t("budget")}
              name="budget"
              options={leadBudgets.map((value) => ({
                value,
                label: t(`budget_${value}`),
              }))}
            />
            <SelectField
              label={t("timing")}
              name="timing"
              options={leadTimings.map((value) => ({
                value,
                label: t(`timing_${value}`),
              }))}
            />
            <Field
              label={t("downPaymentOptional")}
              name="downPayment"
              type="number"
              min={0}
              max={2_000_000_000}
              error={fieldError("downPayment")}
            />
          </div>
          {chooseBranch && (
            <SelectField
              label={t("branch")}
              value={branch ?? ""}
              onChange={(event) => setBranchId(event.target.value)}
              options={branches.map((b) => ({
                value: b.id,
                label: localName(b),
              }))}
            />
          )}
          <SelectField
            label={t("sales")}
            name="assignedTo"
            options={[
              { value: "", label: t("autoAssign") },
              ...salespeople
                .filter((s) => s.branchId === branch)
                .map((s) => ({
                  value: s.id,
                  label: s.isAvailable
                    ? s.fullName
                    : `${s.fullName} (${t("busy")})`,
                })),
            ]}
          />
        </>
      )}
    </FormDialog>
  );
}
