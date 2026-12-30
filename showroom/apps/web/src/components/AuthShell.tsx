import type { ReactNode } from "react";
import { useI18n } from "../lib/i18n";
import { Icon, type IconName } from "./Icon";
import { LanguageButton } from "./ui";

const points: { icon: IconName; key: "inventory" | "leads" | "devices" }[] = [
  { icon: "cars", key: "inventory" },
  { icon: "reception", key: "leads" },
  { icon: "screen", key: "devices" },
];

/** The frame of the signed-out pages: the brand beside the form. */
export function AuthShell({
  title,
  wide,
  children,
}: {
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="sidebar hidden content-center gap-8 p-14 text-white lg:grid">
        <img
          src="/techno-icon.png"
          alt=""
          className="h-24 w-fit rounded-2xl bg-white p-3"
        />
        <div>
          <p className="text-4xl font-bold" dir="ltr">
            TECHNO SALES DEVELOPER
          </p>
          <p className="mt-2 text-xl text-slate-300">{t("tagline")}</p>
        </div>
        <ul className="grid gap-4">
          {points.map((point) => (
            <li key={point.key} className="flex items-center gap-4 text-lg">
              <span className="grid size-12 place-items-center rounded-xl bg-white/10 text-electric">
                <Icon name={point.icon} className="size-6" />
              </span>
              {t(point.key)}
            </li>
          ))}
        </ul>
      </section>
      <section className="grid place-items-center p-6">
        <div className={`w-full ${wide ? "max-w-xl" : "max-w-md"}`}>
          <div className="card rise p-7 sm:p-9">
            <img
              src="/techno-icon.png"
              alt=""
              className="mb-5 h-12 lg:hidden"
            />
            <div className="mb-6 flex items-center justify-between gap-3">
              <h1 className="text-2xl font-bold">{title}</h1>
              <LanguageButton />
            </div>
            {children}
          </div>
        </div>
      </section>
    </main>
  );
}
