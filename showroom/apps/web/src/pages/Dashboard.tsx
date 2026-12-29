import type { Dealership, User } from "@showroom/shared";
import { useState } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { Button, ErrorNote, LanguageButton } from "../components/ui";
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
        { to: "/overview", label: t("overview"), element: <Overview /> },
        {
          to: "/dealerships",
          label: t("dealerships"),
          element: <Dealerships />,
        },
        { to: "/messages", label: t("messages"), element: <Messages /> },
        {
          to: "/website",
          label: t("website"),
          element: <Website />,
          admin: true,
        },
        {
          to: "/website-settings",
          label: t("websiteSettings"),
          element: <WebsiteSettingsPage />,
          admin: true,
        },
        { to: "/users", label: t("users"), element: <Users />, admin: true },
      ]
    : [
        { to: "/inventory", label: t("inventory"), element: <Inventory /> },
        { to: "/leads", label: t("leads"), element: <Leads /> },
        { to: "/models", label: t("models"), element: <Models />, admin: true },
        { to: "/branches", label: t("branches"), element: <Branches /> },
        { to: "/users", label: t("users"), element: <Users />, admin: true },
        {
          to: "/devices",
          label: t("devices"),
          element: <Devices />,
          admin: true,
        },
        {
          to: "/offers",
          label: t("screenOffers"),
          element: <Offers />,
          admin: true,
        },
        {
          to: "/showroom",
          label: t("myShowroom"),
          element: <Showroom dealer={dealer} onChange={reload} />,
          admin: true,
        },
      ];
  const links = [
    ...pages.filter((page) => isAdmin || !("admin" in page)),
    {
      to: "/account",
      label: t("account"),
      element: <Account user={user} />,
    },
  ];

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="flex flex-col gap-4 border-neutral-200 p-4 max-md:border-b md:border-e md:p-6">
        <div className="flex min-h-12 items-center gap-3">
          {dealer?.logoUrl && (
            <img src={dealer.logoUrl} alt="" className="size-12" />
          )}
          <span className="font-semibold">{dealer && localName(dealer)}</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `rounded-md px-3 py-2.5 text-sm font-medium whitespace-nowrap ${isActive ? "bg-black text-white" : "hover:bg-neutral-100"}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-2 md:mt-auto">
          <Button
            variant="secondary"
            onClick={() =>
              signOut().catch((caught: unknown) =>
                setError(
                  caught instanceof RequestError ? caught.code : "internal",
                ),
              )
            }
          >
            {t("signOut")}
          </Button>
          <LanguageButton />
        </div>
        {error && <ErrorNote>{errorText(error)}</ErrorNote>}
      </aside>
      <main className="min-w-0 p-4 md:p-8">
        <Routes>
          {links.map((page) => (
            <Route key={page.to} path={page.to} element={page.element} />
          ))}
          <Route path="*" element={<Navigate to={links[0]!.to} replace />} />
        </Routes>
      </main>
    </div>
  );
}
