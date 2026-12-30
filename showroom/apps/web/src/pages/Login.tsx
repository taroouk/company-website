import { AuthShell } from "../components/AuthShell";
import { Link } from "react-router";
import { Button, ErrorNote, Field, useSubmit } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";

export function Login() {
  const { t, errorText } = useI18n();
  const { signIn } = useSession();
  const { busy, error, onSubmit } = useSubmit((form) =>
    signIn(String(form.get("email")), String(form.get("password"))),
  );
  return (
    <AuthShell title={t("signIn")}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field
          label={t("email")}
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          required
        />
        <Field
          label={t("password")}
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
        />
        {error && <ErrorNote>{errorText(error.code)}</ErrorNote>}
        <Button type="submit" disabled={busy} className="min-h-11">
          {t("signIn")}
        </Button>
      </form>
      <Link
        to="/signup"
        className="mt-5 block text-center font-semibold text-brand-600 hover:underline"
      >
        {t("signUp")}
      </Link>
    </AuthShell>
  );
}
