import type { PlatformOverview } from "@showroom/shared";
import { Link } from "react-router";
import { Button, ErrorNote, PageHeader } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

export function Overview() {
  const { t, errorText } = useI18n();
  const { data, error, reload } =
    useResource<PlatformOverview>("/platform/overview");
  const groups = data && [
    [
      {
        label: t("waitingApproval"),
        value: data.dealerships.pending,
        to: "/dealerships",
      },
      {
        label: t("activeDealerships"),
        value: data.dealerships.active,
        to: "/dealerships",
      },
      {
        label: t("suspendedDealerships"),
        value: data.dealerships.suspended,
        to: "/dealerships",
      },
      { label: t("newMessages"), value: data.newMessages, to: "/messages" },
    ],
    [
      { label: t("branches"), value: data.branches },
      { label: t("inStock"), value: data.cars },
      {
        label: t("screensOnline"),
        value: `${data.screensOnline} / ${data.screens}`,
      },
      {
        label: t("customersThisWeek"),
        value: `${data.customersThisWeek} / ${data.customers}`,
      },
    ],
  ];
  return (
    <>
      <PageHeader
        title={t("overview")}
        action={
          <Button variant="secondary" onClick={reload}>
            {t("refresh")}
          </Button>
        }
      />
      {error && <ErrorNote>{errorText(error)}</ErrorNote>}
      {!data && !error && <p className="text-neutral-600">{t("loading")}</p>}
      {groups?.map((items, i) => (
        <dl
          key={i}
          className="mb-4 grid max-w-4xl grid-cols-2 gap-3 lg:grid-cols-4"
        >
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-neutral-200 p-4"
            >
              <dt className="text-sm text-neutral-600">
                {"to" in item ? (
                  <Link to={item.to!} className="underline underline-offset-4">
                    {item.label}
                  </Link>
                ) : (
                  item.label
                )}
              </dt>
              <dd className="text-2xl font-semibold" dir="ltr">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      ))}
    </>
  );
}
