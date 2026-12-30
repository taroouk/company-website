import type { Dealership, User } from "@showroom/shared";
import { useState } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { Icon } from "../components/Icon";
import { Notifications } from "../components/Notifications";
import { ErrorNote, LanguageButton } from "../components/ui";
import { RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useResource } from "../lib/useResource";
import { Account } from "./Account";
import { Branches } from "./Branches";
import { Dealerships } from "./Dealerships";
import { Devices } from "./Devices";
import { Inventory } from "./Inventory";
import { Leads } from "./Leads";
import { Messages } from "./Messages";
import { Models } from "./Models";
import { Offers } from "./Offers";
import { Overview } from "./Overview";
import { Showroom } from "./Showroom";
import { Users } from "./Users";
import { Website } from "./Website";
import { WebsiteSettingsPage } from "./WebsiteSettings";

export function Dashboard({ user }: { user: User }) {
  const { t, localName, errorText } = useI18n();
  const { signOut } = useSession();
  const [error, setError] = useState<string | null>(null);
  const { data: dealer, reload } = useResource<Dealership>("/dealership");
  const isAdmin = user.role === "admin";
  const pages = user.isPlatform
    ? [
        {
          to: "/overview",
          icon: "home" as const,
          label: t("overview"),
          element: <Overview />,
        },
        {
          to: "/dealerships",
          icon: "building" as const,
          label: t("dealerships"),
          element: <Dealerships />,
        },
        {
          to: "/messages",
          icon: "message" as const,
          label: t("messages"),
          element: <Messages />,
        },
        {
          to: "/website",
          icon: "globe" as const,
          label: t("website"),
          element: <Website />,
          admin: true,
        },
        {
          to: "/website-settings",
          icon: "mail" as const,
          label: t("websiteSettings"),
          element: <WebsiteSettingsPage />,
          admin: true,
        },
        {
          to: "/users",
          icon: "team" as const,
          label: t("users"),
          element: <Users />,
          admin: true,
        },
      ]
    : [
        {
          to: "/inventory",
          icon: "cars" as const,
          label: t("inventory"),
          element: <Inventory />,
        },
        {
          to: "/leads",
          icon: "reception" as const,
          label: t("leads"),
          element: <Leads />,
        },
        {
          to: "/models",
          icon: "layers" as const,
          label: t("models"),
          element: <Models />,
          admin: true,
        },
        {
          to: "/branches",
          icon: "pin" as const,
          label: t("branches"),
          element: <Branches />,
        },
        {
          to: "/users",
          icon: "team" as const,
          label: t("users"),
          element: <Users />,
          admin: true,
        },
        {
          to: "/devices",
          icon: "screen" as const,
          label: t("devices"),
          element: <Devices />,
          admin: true,
        },
        {
          to: "/offers",
          icon: "offers" as const,
          label: t("screenOffers"),
          element: <Offers />,
          admin: true,
        },
        {
          to: "/showroom",
          icon: "building" as const,
          label: t("myShowroom"),
          element: <Showroom dealer={dealer} onChange={reload} />,
          admin: true,
        },
      ];
  const links = [
    ...pages.filter((page) => isAdmin || !("admin" in page)),
    {
      to: "/account",
      icon: "user" as const,
      label: t("account"),
      element: <Account user={user} />,
    },
  ];

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[16rem_1fr]">
      <aside className="sidebar flex flex-col gap-5 p-4 text-white md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:p-5">
        <div className="flex min-h-12 items-center gap-3">
          <img
            src={dealer?.logoUrl ?? "/techno-icon.png"}
            alt=""
            className="size-12 shrink-0 rounded-xl bg-white object-contain p-1.5"
          />
          <span className="leading-tight font-bold">
            {dealer && localName(dealer)}
          </span>
        </div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${isActive ? "bg-brand-600 text-white shadow-lg shadow-brand-600/30" : "text-slate-300 hover:bg-white/10 hover:text-white"}`
              }
            >
              <Icon name={link.icon} />
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="grid gap-3 md:mt-auto md:border-t md:border-white/10 md:pt-4">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 font-bold max-md:hidden">
              {user.fullName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 text-sm max-md:hidden">
              <bdi className="block truncate font-semibold">
                {user.fullName}
              </bdi>
              <span className="text-slate-400">{t(user.role)}</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                signOut().catch((caught: unknown) =>
                  setError(
                    caught instanceof RequestError ? caught.code : "internal",
                  ),
                )
              }
              className="flex min-h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm font-semibold hover:bg-white/10"
            >
              <Icon name="signOut" className="size-4 rtl:-scale-x-100" />
              {t("signOut")}
            </button>
            <LanguageButton />
          </div>
          {error && <ErrorNote>{errorText(error)}</ErrorNote>}
        </div>
      </aside>
      <main className="min-w-0 p-4 md:p-8">
        <div className="relative mx-auto max-w-7xl">
          <div className="mb-3 flex justify-end">
            <Notifications user={user} />
          </div>
          <Routes>
            {links.map((page) => (
              <Route key={page.to} path={page.to} element={page.element} />
            ))}
            <Route path="*" element={<Navigate to={links[0]!.to} replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
