import type { ContentField, WebsiteContent } from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  ErrorNote,
  PageHeader,
  TextField,
  useSubmit,
} from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import { useResource } from "../lib/useResource";

const languages = ["ar", "en"] as const;
const maxImageBytes = 5 * 1024 * 1024;

type Edits = WebsiteContent["edits"];
type Section = { fields: ContentField[]; edits: Edits; onSaved: () => void };

const save = (changes: Record<string, string | null>) =>
  api("PATCH", "/website/content", changes);

function TextSection({ fields, edits, onSaved }: Section) {
  const { t, errorText } = useI18n();
  const [saved, setSaved] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async (form) => {
    const changes: Record<string, string | null> = {};
    for (const field of fields) {
      for (const lang of languages) {
        const key = field.key.replace("*", lang);
        const value = String(form.get(key)).trim();
        // An emptied or unchanged text means the original.
        const next = value && value !== field[lang] ? value : null;
        if (next !== (edits[key] ?? null)) changes[key] = next;
      }
    }
    if (Object.keys(changes).length) await save(changes);
    setSaved(true);
    onSaved();
  });

  return (
    <form
      onSubmit={onSubmit}
      onChange={() => setSaved(false)}
      className="grid gap-5"
    >
      {fields.map((field) => (
        <div key={field.key} className="grid gap-3 md:grid-cols-2">
          {languages.map((lang) => {
            const key = field.key.replace("*", lang);
            const value = edits[key] ?? field[lang];
            return (
              <TextField
                // A new value from the server replaces what is in the box.
                key={`${key}:${value}`}
                label={t(lang === "ar" ? "arabic" : "english")}
                name={key}
                dir={lang === "ar" ? "rtl" : "ltr"}
                lang={lang}
                defaultValue={value}
                maxLength={3000}
                error={error?.fields[key] && t("field_invalid")}
              />
            );
          })}
        </div>
      ))}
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

function ImageField({
  field,
  label,
  edit,
  onSaved,
}: {
  field: ContentField;
  label: string;
  edit: string | undefined;
  onSaved: () => void;
}) {
  const { t, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (file: File | null) => {
    if (file && file.size > maxImageBytes) return setError("invalid_image");
    setBusy(true);
    setError(null);
    try {
      const url = file
        ? (await api<{ url: string }>("POST", "/website/images", file)).url
        : null;
      await save({ [field.key]: url });
      onSaved();
    } catch (caught) {
      setError(caught instanceof RequestError ? caught.code : "internal");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid content-start gap-3">
      <h3 className="text-sm font-medium">{label}</h3>
      <img
        src={edit ?? field.ar}
        alt=""
        className="aspect-video w-full rounded-md border border-neutral-200 object-cover"
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border border-neutral-300 px-4 text-sm font-medium focus-within:outline-2 hover:bg-neutral-100">
          {t(busy ? "loading" : "changeImage")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label={`${t("changeImage")}: ${label}`}
            disabled={busy}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void change(file);
            }}
          />
        </label>
        {edit && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => change(null)}
          >
            {t("restoreOriginal")}
          </Button>
        )}
      </div>
      {error && <ErrorNote>{errorText(error)}</ErrorNote>}
    </div>
  );
}

export function Website() {
  const { t, lang, errorText } = useI18n();
  const { data, error, reload } =
    useResource<WebsiteContent>("/website/content");
  // Kept while a save reloads the page, so open sections stay open.
  const [shown, setShown] = useState<WebsiteContent>();
  if (data && data !== shown) setShown(data);

  if (error) {
    return (
      <>
        <PageHeader title={t("website")} />
        <div className="grid justify-items-start gap-3">
          <ErrorNote>{errorText(error)}</ErrorNote>
          <Button variant="secondary" onClick={reload}>
            {t("retry")}
          </Button>
        </div>
      </>
    );
  }
  if (!shown) {
    return (
      <>
        <PageHeader title={t("website")} />
        <p className="text-neutral-600">{t("loading")}</p>
      </>
    );
  }

  const { fields, edits } = shown;
  const sectionOf = (field: ContentField) => field.key.split(".")[0]!;
  const sections = [...new Set(fields.map(sectionOf))];

  // Project pictures take the project's own, possibly edited, title.
  const imageLabel = (id: string) => {
    if (id === "hero" || id === "about") return t(`image_${id}`);
    const index = Number(id.replace("project-", "")) - 1;
    const title = fields.find(
      (f) => f.key === `projects.items.*.${index}.title`,
    );
    return (
      edits[`projects.items.${lang}.${index}.title`] ?? title?.[lang] ?? id
    );
  };

  return (
    <>
      <PageHeader title={t("website")} />
      <p className="mb-5 text-neutral-600">{t("websiteHint")}</p>
      <div className="grid max-w-4xl gap-3">
        {sections.map((name) => {
          const items = fields.filter((field) => sectionOf(field) === name);
          return (
            <details
              key={name}
              className="rounded-lg border border-neutral-200 p-4"
            >
              <summary className="cursor-pointer font-semibold">
                {t(`content_${name}` as Key) ?? name}
              </summary>
              <div className="mt-5 grid gap-5">
                {name === "hero" && (
                  <p className="text-sm text-neutral-600">
                    {t("content_hero_hint")}
                  </p>
                )}
                {name === "images" ? (
                  <>
                    <p className="text-sm text-neutral-600">{t("imageHint")}</p>
                    <div className="grid gap-6 sm:grid-cols-2">
                      {items.map((field) => (
                        <ImageField
                          key={field.key}
                          field={field}
                          label={imageLabel(field.key.split(".")[1]!)}
                          edit={edits[field.key]}
                          onSaved={reload}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <TextSection fields={items} edits={edits} onSaved={reload} />
                )}
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
