import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import { Button } from "./components/ui";
import { I18nProvider, useI18n } from "./lib/i18n";
import { SessionProvider, useSession } from "./lib/session";
import { Dashboard } from "./pages/Dashboard";
import { Login } from "./pages/Login";
import { Screen } from "./pages/Screen";
import { Signup } from "./pages/Signup";
import "./styles.css";

function StaffApp() {
  const { status, user, restore } = useSession();
  const { t, errorText } = useI18n();
  const { pathname } = useLocation();
  if (status === "ready") {
    if (user) return <Dashboard user={user} />;
    return pathname === "/signup" ? <Signup /> : <Login />;
  }
  return (
    <main className="grid min-h-dvh place-content-center gap-4 text-center">
      <p>{status === "loading" ? t("loading") : errorText("network")}</p>
      {status === "offline" && <Button onClick={restore}>{t("retry")}</Button>}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/screen" element={<Screen />} />
          <Route
            path="*"
            element={
              <SessionProvider>
                <StaffApp />
              </SessionProvider>
            }
          />
        </Routes>
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
);
