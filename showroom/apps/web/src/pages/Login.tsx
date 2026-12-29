import { Link } from "react-router";
import {
  Button,
  ErrorNote,
  Field,
  LanguageButton,
  useSubmit,
} from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";

export function Login() {
  const { t, errorText } = useI18n();
  const { signIn } = useSession();
  const { busy, error, onSubmit } = useSubmit((form) =>
    signIn(String(form.get("email")), String(form.get("password"))),
  );
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm">
        <img src="/techno-icon.png" alt="" className="mb-6 h-14" />
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">{t("signIn")}</h1>
          <LanguageButton />
        </div>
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
        <Link to="/signup" className="mt-4 inline-block underline">
          {t("signUp")}
        </Link>
      </div>
    </main>
  );
}
