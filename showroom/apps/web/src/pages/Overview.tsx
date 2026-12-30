import type { PlatformOverview } from "@showroom/shared";
import { Link } from "react-router";
import {
  Button,
  ErrorNote,
  PageHeader,
  Placeholder,
  StatCard,
} from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";
import { useEffect } from "react";

export function Overview() {
  const { t, errorText } = useI18n();
  const { data, error, reload } =
    useResource<PlatformOverview>("/platform/overview");
  // A screen that goes off says nothing, so look again now and then.
  useEffect(() => {
    const timer = setInterval(reload, 30_000);
    return () => clearInterval(timer);
  }, [reload]);
  const groups = data && [
    [
      {
        label: t("waitingApproval"),
        icon: "clock" as const,
        value: data.dealerships.pending,
        to: "/dealerships",
      },
      {
        label: t("activeDealerships"),
        icon: "check" as const,
        value: data.dealerships.active,
        to: "/dealerships",
      },
      {
        label: t("suspendedDealerships"),
        icon: "pause" as const,
        value: data.dealerships.suspended,
        to: "/dealerships",
      },
      {
        label: t("newMessages"),
        icon: "message" as const,
        value: data.newMessages,
        to: "/messages",
      },
    ],
    [
      {
        label: t("screensOnline"),
        icon: "screen" as const,
        value: `${data.screensOnline} / ${data.screens}`,
      },
      {
        label: t("customersThisWeek"),
        icon: "reception" as const,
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
      {!data && !error && <Placeholder busy>{t("loading")}</Placeholder>}
      {groups?.map((items, i) => (
        <dl key={i} className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((item) => (
            <StatCard
              key={item.label}
              icon={item.icon}
              label={
                "to" in item ? (
                  <Link
                    to={item.to!}
                    className="hover:text-brand-600 hover:underline"
                  >
                    {item.label}
                  </Link>
                ) : (
                  item.label
                )
              }
              value={<bdi dir="ltr">{item.value}</bdi>}
            />
          ))}
        </dl>
      ))}
    </>
  );
}
