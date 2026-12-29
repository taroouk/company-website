import {
  dealershipStatuses,
  type Page,
  type PlatformAccount,
  type PlatformDealership,
} from "@showroom/shared";
import { useEffect, useState } from "react";
import { DealershipFields } from "../components/DealershipFields";
import {
  Button,
  Dialog,
  ErrorNote,
  Field,
  FormDialog,
  PageHeader,
  Pager,
  SelectField,
  StatusTag,
  Table,
} from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useResource } from "../lib/useResource";

const pageSize = 20;

type Open =
  | { kind: "add" }
  | { kind: "edit" | "accounts" | "suspend"; dealer: PlatformDealership }
  | null;

export function Dealerships() {
  const { t, localName, errorText, lang } = useI18n();
  const isAdmin = useSession().user?.role === "admin";
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const query = new URLSearchParams(
    Object.entries({
      q,
      status,
      page: `${page}`,
      pageSize: `${pageSize}`,
    }).filter(([, value]) => value),
  );
  const { data, error, reload } = useResource<Page<PlatformDealership>>(
    `/platform/dealerships?${query}`,
  );
  const done = () => {
    setOpen(null);
    reload();
  };

  const setStatusOf = async (
    dealer: PlatformDealership,
    next: "active" | "suspended",
  ) => {
    setProblem(null);
    try {
      await api("PATCH", `/platform/dealerships/${dealer.id}`, {
        status: next,
      });
    } catch (caught) {
      setProblem(caught instanceof RequestError ? caught.code : "internal");
    }
    done();
  };

  return (
    <>
      <PageHeader
        title={t("dealerships")}
        action={
          <Button onClick={() => setOpen({ kind: "add" })}>{t("add")}</Button>
        }
      />
      <div className="mb-4 grid max-w-xl gap-3 sm:grid-cols-2">
        <Field
          label={t("searchDealerships")}
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          maxLength={120}
        />
        <SelectField
          label={t("status")}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: "", label: t("all") },
            ...dealershipStatuses.map((value) => ({
              value,
              label: t(`dealer_${value}`),
            })),
          ]}
        />
      </div>
      {problem && <ErrorNote>{errorText(problem)}</ErrorNote>}
      <Table
        rows={data?.data}
        error={error}
        onRetry={reload}
        columns={[
          {
            label: t("dealership"),
            cell: (d) => (
              <>
                <bdi className="block font-semibold">{localName(d)}</bdi>
                <bdi className="block text-neutral-600">{d.ownerName}</bdi>
                <bdi className="block text-neutral-600">{d.ownerEmail}</bdi>
                {d.phone && (
                  <a href={`tel:${d.phone}`} dir="ltr" className="underline">
                    {d.phone}
                  </a>
                )}
              </>
            ),
          },
          {
            label: t("status"),
            cell: (d) => (
              <StatusTag
                on={d.status === "active"}
                label={t(`dealer_${d.status}`)}
              />
            ),
          },
          {
            label: t("actions"),
            cell: (d) => (
              <div className="flex gap-2">
                {d.status !== "pending" && !isAdmin ? null : d.status ===
                  "active" ? (
                  <Button
                    variant="secondary"
                    onClick={() => setOpen({ kind: "suspend", dealer: d })}
                  >
                    {t("suspend")}
                  </Button>
                ) : (
                  <Button onClick={() => setStatusOf(d, "active")}>
                    {t(d.status === "pending" ? "approve" : "reactivate")}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() => setOpen({ kind: "edit", dealer: d })}
                >
                  {t("edit")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setOpen({ kind: "accounts", dealer: d })}
                >
                  {t("accounts")}
                </Button>
              </div>
            ),
          },
          { label: t("branches"), cell: (d) => d.branches },
          { label: t("inStock"), cell: (d) => d.cars },
          { label: t("devices"), cell: (d) => d.screens },
          { label: t("leads"), cell: (d) => d.customers },
          {
            label: t("date"),
            cell: (d) =>
              new Date(d.createdAt).toLocaleDateString(
                lang === "ar" ? "ar-EG" : "en-GB",
                { dateStyle: "medium" },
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

      {open?.kind === "add" && (
        <FormDialog
          title={`${t("add")} — ${t("dealership")}`}
          onClose={() => setOpen(null)}
          action={async (form) => {
            await api(
              "POST",
              "/platform/dealerships",
              Object.fromEntries(form),
            );
            done();
          }}
        >
          {(fieldError) => <DealershipFields fieldError={fieldError} />}
        </FormDialog>
      )}
      {open?.kind === "edit" && (
        <FormDialog
          title={`${t("edit")} — ${localName(open.dealer)}`}
          onClose={() => setOpen(null)}
          action={async (form) => {
            const { phone, ...names } = Object.fromEntries(form);
            await api("PATCH", `/platform/dealerships/${open.dealer.id}`, {
              ...names,
              ...(phone && { phone }),
            });
            done();
          }}
        >
          {(fieldError) => (
            <>
              <Field
                label={t("dealershipNameAr")}
                name="nameAr"
                defaultValue={open.dealer.nameAr}
                error={fieldError("nameAr")}
                maxLength={120}
                required
              />
              <Field
                label={t("dealershipNameEn")}
                name="nameEn"
                dir="ltr"
                defaultValue={open.dealer.nameEn}
                error={fieldError("nameEn")}
                maxLength={120}
                required
              />
              <Field
                label={t("phone")}
                name="phone"
                dir="ltr"
                defaultValue={open.dealer.phone ?? ""}
                error={fieldError("phone")}
                maxLength={20}
              />
            </>
          )}
        </FormDialog>
      )}
      {open?.kind === "suspend" && (
        <Dialog
          title={`${t("suspend")} — ${localName(open.dealer)}`}
          onClose={() => setOpen(null)}
        >
          <p className="mb-5">{t("suspendWarning")}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={() => setStatusOf(open.dealer, "suspended")}>
              {t("suspend")}
            </Button>
          </div>
        </Dialog>
      )}
      {open?.kind === "accounts" && (
        <Accounts dealer={open.dealer} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

function Accounts({
  dealer,
  onClose,
}: {
  dealer: PlatformDealership;
  onClose: () => void;
}) {
  const { t, localName } = useI18n();
  const isAdmin = useSession().user?.role === "admin";
  const base = `/platform/dealerships/${dealer.id}/users`;
  const { data, error } = useResource<PlatformAccount[]>(base);
  const [resetting, setResetting] = useState<PlatformAccount | null>(null);

  if (resetting) {
    return (
      <FormDialog
        key={resetting.id}
        title={`${t("resetPassword")} — ${resetting.fullName}`}
        onClose={() => setResetting(null)}
        action={async (form) => {
          await api(
            "POST",
            `${base}/${resetting.id}/password`,
            Object.fromEntries(form),
          );
          setResetting(null);
        }}
      >
        {(fieldError) => (
          <Field
            label={t("password")}
            hint={t("passwordHint")}
            name="password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            minLength={10}
            maxLength={200}
            error={fieldError("password")}
            required
          />
        )}
      </FormDialog>
    );
  }
  return (
    <Dialog title={`${t("accounts")} — ${localName(dealer)}`} onClose={onClose}>
      {error && <ErrorNote>{t("field_invalid")}</ErrorNote>}
      {!data && !error && <p>{t("loading")}</p>}
      <ul className="mb-5 grid max-h-80 gap-3 overflow-y-auto">
        {data?.map((account) => (
          <li
            key={account.id}
            className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-3 text-sm"
          >
            <div className="min-w-0">
              <bdi className="block font-semibold">{account.fullName}</bdi>
              <bdi className="block break-all text-neutral-600">
                {account.email}
              </bdi>
              {t(account.role)}
              {!account.isActive && ` · ${t("inactive")}`}
            </div>
            {isAdmin && (
              <Button variant="secondary" onClick={() => setResetting(account)}>
                {t("resetPassword")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={onClose}>
        {t("close")}
      </Button>
    </Dialog>
  );
}
