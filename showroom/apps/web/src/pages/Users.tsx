import {
  dealershipRoles,
  platformRoles,
  type Branch,
  type Page,
  type User,
} from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  CheckField,
  Field,
  FormDialog,
  PageHeader,
  Pager,
  SelectField,
  StatusTag,
  Table,
} from "../components/ui";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useResource } from "../lib/useResource";

const pageSize = 50;

export function Users() {
  const { t, localName } = useI18n();
  const me = useSession().user;
  const [page, setPage] = useState(1);
  const { data, error, reload } = useResource<Page<User>>(
    `/users?page=${page}&pageSize=${pageSize}`,
  );
  const branches = useResource<Branch[]>("/branches").data ?? [];
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [removing, setRemoving] = useState<User | null>(null);
  const user = editing === "new" ? null : editing;
  // Techno has no branches, and only its admins can manage the website.
  const isPlatform = me?.isPlatform === true;
  const isSelf = user !== null && user.id === me?.id;

  const save = async (form: FormData) => {
    const password = form.get("password");
    const body = {
      fullName: form.get("fullName"),
      email: form.get("email"),
      branchId: form.get("branchId") || null,
      ...(password && { password }),
      // Not offered on your own account, so not in the form either.
      ...(!isSelf && { role: form.get("role") }),
      ...(user && !isSelf && { isActive: form.has("isActive") }),
    };
    await (user
      ? api("PATCH", `/users/${user.id}`, body)
      : api("POST", "/users", body));
    setEditing(null);
    reload();
  };

  const branchName = (id: string | null) => {
    const branch = branches.find((b) => b.id === id);
    return branch ? localName(branch) : id ? "—" : t("noBranch");
  };

  return (
    <>
      <PageHeader
        title={t("users")}
        action={<Button onClick={() => setEditing("new")}>{t("add")}</Button>}
      />
      <Table
        rows={data?.data}
        error={error}
        onRetry={reload}
        columns={[
          { label: t("name"), cell: (u) => u.fullName },
          {
            label: t("email"),
            cell: (u) => <span dir="ltr">{u.email}</span>,
          },
          { label: t("role"), cell: (u) => t(u.role) },
          // Techno has no branches.
          ...(isPlatform
            ? []
            : [
                {
                  label: t("branch"),
                  cell: (u: User) => branchName(u.branchId),
                },
              ]),
          {
            label: t("status"),
            cell: (u) => (
              <StatusTag
                on={u.isActive}
                label={t(u.isActive ? "active" : "inactive")}
              />
            ),
          },
          {
            label: t("edit"),
            cell: (u) => (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setEditing(u)}>
                  {t("edit")}
                </Button>
                {u.id !== me?.id && (
                  <Button variant="danger" onClick={() => setRemoving(u)}>
                    {t("delete")}
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <Pager
        page={page}
        pageSize={pageSize}
        total={data?.total ?? 0}
        onChange={setPage}
      />
      {removing && (
        <FormDialog
          title={`${t("delete")} — ${removing.fullName}`}
          submitLabel={t("delete")}
          onClose={() => setRemoving(null)}
          action={async () => {
            await api("DELETE", `/users/${removing.id}`);
            setRemoving(null);
            reload();
          }}
        >
          {() => <p>{t("deleteUserHint")}</p>}
        </FormDialog>
      )}
      {editing && (
        <FormDialog
          title={`${t(user ? "edit" : "add")} — ${t("users")}`}
          onClose={() => setEditing(null)}
          action={save}
        >
          {(fieldError) => (
            <>
              <Field
                label={t("name")}
                name="fullName"
                defaultValue={user?.fullName}
                error={fieldError("fullName")}
                maxLength={120}
                required
              />
              <Field
                label={t("email")}
                name="email"
                type="email"
                dir="ltr"
                autoComplete="off"
                defaultValue={user?.email}
                error={fieldError("email")}
                required
              />
              <Field
                label={t(user ? "newPassword" : "password")}
                hint={t("passwordHint")}
                name="password"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                minLength={10}
                error={fieldError("password")}
                required={!user}
              />
              {!isSelf && (
                <SelectField
                  label={t("role")}
                  name="role"
                  defaultValue={
                    user?.role ?? (isPlatform ? "support" : "sales")
                  }
                  options={(isPlatform ? platformRoles : dealershipRoles).map(
                    (r) => ({ value: r, label: t(r) }),
                  )}
                />
              )}
              {!isPlatform && (
                <SelectField
                  label={t("branch")}
                  name="branchId"
                  defaultValue={user?.branchId ?? ""}
                  error={fieldError("branchId")}
                  options={[
                    { value: "", label: t("noBranch") },
                    ...branches.map((b) => ({
                      value: b.id,
                      label: localName(b),
                    })),
                  ]}
                />
              )}
              {user && !isSelf && (
                <CheckField
                  label={t("active")}
                  name="isActive"
                  defaultChecked={user.isActive}
                />
              )}
            </>
          )}
        </FormDialog>
      )}
    </>
  );
}
