import type { WebsiteSettings } from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  ErrorNote,
  Field,
  PageHeader,
  useSubmit,
} from "../components/ui";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

function SettingsForm({ settings }: { settings: WebsiteSettings }) {
  const { t, errorText } = useI18n();
  const [saved, setSaved] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async (form) => {
    await api("PATCH", "/website/settings", {
      notifyEmail: form.get("notifyEmail") || null,
      // People type +20 100…, 0020100… or 20100…
      whatsapp:
        String(form.get("whatsapp"))
          .replace(/[\s()+-]/g, "")
          .replace(/^00/, "") || null,
    });
    setSaved(true);
  });
  const fieldError = (name: string) =>
    error?.fields[name] ? t("field_invalid") : undefined;

  return (
    <form
      onSubmit={onSubmit}
      onChange={() => setSaved(false)}
      className="grid max-w-md gap-5"
    >
      <Field
        label={t("notifyEmail")}
        hint={settings.canSendEmail ? undefined : t("notifyEmailOff")}
        name="notifyEmail"
        type="email"
        dir="ltr"
        defaultValue={settings.notifyEmail ?? ""}
        error={fieldError("notifyEmail")}
      />
      <Field
        label={t("whatsapp")}
        hint={t("whatsappHint")}
        name="whatsapp"
        type="tel"
        dir="ltr"
        defaultValue={settings.whatsapp ?? ""}
        error={fieldError("whatsapp")}
      />
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={busy}>
          {t("save")}
        </Button>
        {saved && <span role="status">{t("saved")}</span>}
        {error && <ErrorNote>{errorText(error.code)}</ErrorNote>}
      </div>
    </form>
  );
}

export function WebsiteSettingsPage() {
  const { t, errorText } = useI18n();
  const { data, error } = useResource<WebsiteSettings>("/website/settings");
  return (
    <>
      <PageHeader title={t("websiteSettings")} />
      {error && <ErrorNote>{errorText(error)}</ErrorNote>}
      {data && <SettingsForm settings={data} />}
    </>
  );
}
