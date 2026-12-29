import { useState } from "react";
import { Link } from "react-router";
import { DealershipFields } from "../components/DealershipFields";
import { Button, ErrorNote, LanguageButton, useSubmit } from "../components/ui";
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
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-xl">
        <img src="/techno-icon.png" alt="" className="mb-6 h-14" />
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">{t("signUp")}</h1>
          <LanguageButton />
        </div>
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
        <Link to="/" className="underline">
          {t("signIn")}
        </Link>
      </div>
    </main>
  );
}
