import { AuthShell } from "../components/AuthShell";
import { useState } from "react";
import { Link } from "react-router";
import { DealershipFields } from "../components/DealershipFields";
import { Button, ErrorNote, useSubmit } from "../components/ui";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";

export function Signup() {
  const { t, errorText } = useI18n();
  const [sent, setSent] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async (form) => {
    await api("POST", "/auth/signup", Object.fromEntries(form));
    setSent(true);
  });
  return (
    <AuthShell title={t("signUp")} wide>
      {sent ? (
        <p role="status" className="mb-4">
          {t("signUpSent")}
        </p>
      ) : (
        <form onSubmit={onSubmit} className="mb-4 grid gap-4">
          <DealershipFields
            fieldError={(name) =>
              error?.fields[name] ? t("field_invalid") : undefined
            }
          />
          {error && (
            <ErrorNote>
              {errorText(
                error.code === "already_exists" ? "email_taken" : error.code,
              )}
            </ErrorNote>
          )}
          <Button type="submit" disabled={busy} className="min-h-11">
            {t("sendRequest")}
          </Button>
        </form>
      )}
      <Link to="/" className="font-semibold text-brand-600 hover:underline">
        {t("signIn")}
      </Link>
    </AuthShell>
  );
}
