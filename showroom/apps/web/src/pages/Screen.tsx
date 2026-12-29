import type {
  Dealership,
  Device,
  InventorySummary,
  OwnDevice,
} from "@showroom/shared";
import { useCallback, useEffect, useState } from "react";
import { ScreenHome } from "../components/ScreenHome";
import { LanguageButton, useSubmit } from "../components/ui";
import { deviceApi, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";

const storageKey = "deviceToken";
// Also how soon a change made in the dashboard appears.
const refreshMs = 15_000;

/** Entry point for showroom screens. Pairs the device, then keeps it online. */
export function Screen() {
  const { t, errorText } = useI18n();
  const [token, setToken] = useState(() => localStorage.getItem(storageKey));
  const [view, setView] = useState<{
    dealer: Dealership;
    device: OwnDevice;
    stock: InventorySummary;
  } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const connect = useCallback(async (deviceToken: string) => {
    try {
      await deviceApi("POST", "/devices/me/heartbeat", deviceToken);
      const [dealer, device, stock] = await Promise.all([
        deviceApi<Dealership>("GET", "/dealership", deviceToken),
        deviceApi<OwnDevice>("GET", "/devices/me", deviceToken),
        deviceApi<InventorySummary>("GET", "/inventory/summary", deviceToken),
      ]);
      setView({ dealer, device, stock });
      setProblem(null);
    } catch (caught) {
      const code = caught instanceof RequestError ? caught.code : "internal";
      if (code === "unauthorized") {
        localStorage.removeItem(storageKey);
        setToken(null);
        setView(null);
      } else {
        setProblem(code);
      }
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const beat = () => void connect(token);
    beat();
    const timer = setInterval(beat, refreshMs);
    return () => clearInterval(timer);
  }, [token, connect]);

  const { busy, error, onSubmit } = useSubmit(async (form) => {
    const paired = await deviceApi<{ deviceToken: string; device: Device }>(
      "POST",
      "/devices/pair",
      null,
      { code: form.get("code") },
    );
    localStorage.setItem(storageKey, paired.deviceToken);
    setToken(paired.deviceToken);
  });

  if (token && view)
    return <ScreenHome {...view} token={token} online={!problem} />;

  return (
    <main className="grid min-h-dvh place-items-center bg-screen p-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-panel-line bg-panel p-8 text-center">
        {token ? (
          <>
            <h1 className="mb-2 text-2xl font-semibold">{t("loading")}</h1>
            {problem && <p role="alert">{errorText(problem)}</p>}
          </>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-5">
            <h1 className="text-2xl font-semibold">{t("pairScreen")}</h1>
            <input
              name="code"
              aria-label={t("pairingCode")}
              dir="ltr"
              autoComplete="off"
              autoCapitalize="characters"
              minLength={8}
              maxLength={8}
              required
              className="min-h-16 w-full rounded-lg border border-panel-line bg-screen text-center font-mono text-3xl tracking-widest uppercase"
            />
            {error && <p role="alert">{errorText(error.code)}</p>}
            <button
              type="submit"
              disabled={busy}
              className="min-h-14 rounded-lg bg-electric text-lg font-semibold text-screen disabled:opacity-50"
            >
              {t("pair")}
            </button>
          </form>
        )}
        <LanguageButton className="mt-5" />
      </div>
    </main>
  );
}
