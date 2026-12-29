import type { Branch } from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  CheckField,
  Field,
  FormDialog,
  PageHeader,
  StatusTag,
  Table,
} from "../components/ui";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useResource } from "../lib/useResource";

export function Branches() {
  const { t } = useI18n();
  const isAdmin = useSession().user?.role === "admin";
  const { data, error, reload } = useResource<Branch[]>("/branches");
  const [editing, setEditing] = useState<Branch | "new" | null>(null);
  const branch = editing === "new" ? null : editing;

  const save = async (form: FormData) => {
    const body = {
      nameAr: form.get("nameAr"),
      nameEn: form.get("nameEn"),
      phone: form.get("phone") || null,
      ...(branch && { isActive: form.has("isActive") }),
    };
    await (branch
      ? api("PATCH", `/branches/${branch.id}`, body)
      : api("POST", "/branches", body));
    setEditing(null);
    reload();
  };

  return (
    <>
      <PageHeader
        title={t("branches")}
        action={
          isAdmin && (
            <Button onClick={() => setEditing("new")}>{t("add")}</Button>
          )
        }
      />
      <Table
        rows={data}
        error={error}
        onRetry={reload}
        columns={[
          { label: t("nameAr"), cell: (b) => b.nameAr },
          { label: t("nameEn"), cell: (b) => b.nameEn },
          {
            label: t("phone"),
            cell: (b) => <span dir="ltr">{b.phone ?? "—"}</span>,
          },
          ...(isAdmin
            ? [
                {
                  label: t("status"),
                  cell: (b: Branch) => (
                    <StatusTag
                      on={b.isActive}
                      label={t(b.isActive ? "active" : "inactive")}
                    />
                  ),
                },
                {
                  label: t("edit"),
                  cell: (b: Branch) => (
                    <Button variant="secondary" onClick={() => setEditing(b)}>
                      {t("edit")}
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      {editing && (
        <FormDialog
          title={`${t(branch ? "edit" : "add")} — ${t("branch")}`}
          onClose={() => setEditing(null)}
          action={save}
        >
          {(fieldError) => (
            <>
              <Field
                label={t("nameAr")}
                name="nameAr"
                dir="rtl"
                defaultValue={branch?.nameAr}
                error={fieldError("nameAr")}
                maxLength={120}
                required
              />
              <Field
                label={t("nameEn")}
                name="nameEn"
                dir="ltr"
                defaultValue={branch?.nameEn}
                error={fieldError("nameEn")}
                maxLength={120}
                required
              />
              <Field
                label={t("phone")}
                name="phone"
                type="tel"
                dir="ltr"
                defaultValue={branch?.phone ?? ""}
                error={fieldError("phone")}
                maxLength={20}
              />
              {branch && (
                <CheckField
                  label={t("active")}
                  name="isActive"
                  defaultChecked={branch.isActive}
                />
              )}
            </>
          )}
        </FormDialog>
      )}
    </>
  );
}
