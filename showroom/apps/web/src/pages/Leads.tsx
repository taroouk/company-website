import {
  leadStatuses,
  type Branch,
  type Lead,
  type Page,
  type Salesperson,
} from "@showroom/shared";
import { useEffect, useState } from "react";
import { AddCustomer } from "../components/AddCustomer";
import {
  Button,
  ErrorNote,
  PageHeader,
  Pager,
  Pill,
  SelectField,
  Table,
} from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useResource } from "../lib/useResource";

const pageSize = 25;
// The customer is standing in the showroom, so new ones must show quickly.
const refreshMs = 15_000;

export function Leads() {
  const { t } = useI18n();
  const canAssign = useSession().user?.role !== "sales";
  return canAssign ? <AssignableLeads /> : <LeadList title={t("leads")} />;
}

function AssignableLeads() {
  const { t } = useI18n();
  const { data } = useResource<Salesperson[]>("/leads/salespeople");
  return <LeadList title={t("leads")} salespeople={data ?? []} />;
}

function LeadList({
  title,
  salespeople,
}: {
  title: string;
  salespeople?: Salesperson[];
}) {
  const { t, lang, localName, errorText } = useI18n();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const me = useSession().user;
  const isAdmin = me?.role === "admin";
  const isSales = me?.role === "sales";
  const { data, error, reload } = useResource<Page<Lead>>(
    `/leads?page=${page}&pageSize=${pageSize}${status && `&status=${status}`}`,
  );
  const branches = useResource<Branch[]>("/branches").data ?? [];

  useEffect(() => {
    const timer = setInterval(reload, refreshMs);
    return () => clearInterval(timer);
  }, [reload]);

  const update = async (lead: Lead, change: object) => {
    setProblem(null);
    try {
      await api("PATCH", `/leads/${lead.id}`, change);
    } catch (caught) {
      setProblem(caught instanceof RequestError ? caught.code : "internal");
    }
    reload();
  };

  const claim = async (lead: Lead) => {
    setProblem(null);
    try {
      await api("POST", `/leads/${lead.id}/claim`);
    } catch (caught) {
      setProblem(caught instanceof RequestError ? caught.code : "internal");
    }
    reload();
  };

  const select =
    "min-h-10 rounded-lg border border-line bg-white px-2 font-medium";
  return (
    <>
      <PageHeader
        title={title}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={reload}>
              {t("refresh")}
            </Button>
            {salespeople && (
              <Button onClick={() => setAdding(true)}>
                {t("addCustomer")}
              </Button>
            )}
          </div>
        }
      />
      <div className="card mb-4 max-w-72 p-4">
        <SelectField
          label={t("status")}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          options={[
            { value: "", label: t("all") },
            ...leadStatuses.map((value) => ({
              value,
              label: t(`lead_${value}`),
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
            label: t("name"),
            cell: (lead) => (
              <>
                <bdi className="block font-semibold">{lead.name}</bdi>
                {lead.phone ? (
                  <a href={`tel:${lead.phone}`} dir="ltr" className="underline">
                    {lead.phone}
                  </a>
                ) : (
                  <span className="text-muted">{t("phoneAfterClaim")}</span>
                )}
              </>
            ),
          },
          {
            label: t("request"),
            cell: (lead) => (
              <>
                <span className="block">
                  {t(`purpose_${lead.purpose}`)} · {t(`budget_${lead.budget}`)}
                </span>
                {t(`timing_${lead.timing}`)}
                {lead.car && <bdi className="block">{lead.car}</bdi>}
                {lead.category && (
                  <span className="block">
                    {t("requestedType")}: {t(`category_${lead.category}`)}
                  </span>
                )}
                {lead.downPayment !== null && (
                  <span className="block">
                    {t("downPaymentAmount")}:{" "}
                    <bdi>{lead.downPayment.toLocaleString("en-US")}</bdi>{" "}
                    {t("egp")}
                  </span>
                )}
              </>
            ),
          },
          {
            label: t("claim"),
            cell: (lead) =>
              lead.acceptedAt ? (
                <Pill tone="green">{t("claimed")}</Pill>
              ) : lead.status === "closed" ? (
                "—"
              ) : isSales || lead.assignedTo ? (
                <Button onClick={() => claim(lead)}>
                  {t(isSales ? "claimCustomer" : "markClaimed")}
                </Button>
              ) : (
                <Pill tone="amber">{t("notClaimed")}</Pill>
              ),
          },
          {
            label: t("status"),
            cell: (lead) => (
              <select
                aria-label={`${t("status")}: ${lead.name}`}
                value={lead.status}
                disabled={isSales && !lead.assignedTo}
                onChange={(event) =>
                  update(lead, { status: event.target.value })
                }
                className={select}
              >
                {leadStatuses.map((value) => (
                  <option key={value} value={value}>
                    {t(`lead_${value}`)}
                  </option>
                ))}
              </select>
            ),
          },
          ...(salespeople
            ? [
                {
                  label: t("sales"),
                  cell: (lead: Lead) => (
                    <select
                      aria-label={`${t("sales")}: ${lead.name}`}
                      value={lead.assignedTo ?? ""}
                      onChange={(event) =>
                        update(lead, { assignedTo: event.target.value })
                      }
                      className={select}
                    >
                      {/* Current choice may no longer be on the list. */}
                      {!salespeople.some((s) => s.id === lead.assignedTo) && (
                        <option value={lead.assignedTo ?? ""} disabled>
                          {lead.salesperson ?? t("unassigned")}
                        </option>
                      )}
                      {salespeople
                        .filter((s) => s.branchId === lead.branchId)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName}
                            {!s.isAvailable && ` (${t("busy")})`}
                          </option>
                        ))}
                    </select>
                  ),
                },
              ]
            : []),
          {
            label: t("branch"),
            cell: (lead) =>
              localName({
                nameAr: lead.branchNameAr,
                nameEn: lead.branchNameEn,
              }),
          },
          {
            label: t("date"),
            cell: (lead) =>
              new Date(lead.createdAt).toLocaleString(
                lang === "ar" ? "ar-EG" : "en-GB",
                { dateStyle: "medium", timeStyle: "short" },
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
      {adding && salespeople && (
        <AddCustomer
          branches={branches.filter((b) => b.isActive)}
          salespeople={salespeople}
          chooseBranch={isAdmin}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </>
  );
}
