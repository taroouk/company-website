import type { User } from "@showroom/shared";
import { useState } from "react";
import { CheckField, ErrorNote, PageHeader } from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";

export function Account({ user }: { user: User }) {
  const { t, errorText } = useI18n();
  const { setUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setAvailable = async (isAvailable: boolean) => {
    setBusy(true);
    setError(null);
    try {
      setUser(await api("PATCH", "/users/me/availability", { isAvailable }));
    } catch (caught) {
      setError(caught instanceof RequestError ? caught.code : "internal");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={t("account")} />
      <p className="font-medium">{user.fullName}</p>
      <p className="mb-4 text-neutral-600">
        {t(user.role)} · <span dir="ltr">{user.email}</span>
      </p>
      {user.role === "sales" && (
        <CheckField
          label={t("available")}
          checked={user.isAvailable}
          disabled={busy}
          onChange={(event) => setAvailable(event.target.checked)}
        />
      )}
      {error && <ErrorNote>{errorText(error)}</ErrorNote>}
    </>
  );
}
