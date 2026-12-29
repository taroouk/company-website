import {
  deviceTypes,
  orientations,
  screenSections,
  type Branch,
  type Device,
  type Page,
  type PairingCode,
} from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  CheckField,
  Dialog,
  ErrorNote,
  Field,
  FormDialog,
  PageHeader,
  Pager,
  SelectField,
  StatusTag,
  Table,
} from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

const pageSize = 50;

export function Devices() {
  const { t, localName, errorText } = useI18n();
  const [page, setPage] = useState(1);
  const { data, error, reload } = useResource<Page<Device>>(
    `/devices?page=${page}&pageSize=${pageSize}`,
  );
  const branches = useResource<Branch[]>("/branches").data ?? [];
  const [editing, setEditing] = useState<Device | "new" | null>(null);
  const [contentOf, setContentOf] = useState<Device | null>(null);
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [unpairing, setUnpairing] = useState<Device | null>(null);
  const [pairError, setPairError] = useState<string | null>(null);
  const device = editing === "new" ? null : editing;

  const save = async (form: FormData) => {
    const body = {
      name: form.get("name"),
      type: form.get("type"),
      orientation: form.get("orientation"),
      branchId: form.get("branchId"),
      ...(device && { isActive: form.has("isActive") }),
    };
    if (device) await api("PATCH", `/devices/${device.id}`, body);
    else setPairing(await api<PairingCode>("POST", "/devices", body));
    setEditing(null);
    reload();
  };

  const saveContent = async (form: FormData) => {
    await api("PATCH", `/devices/${contentOf!.id}`, {
      content: {
        sections: form.getAll("sections"),
        welcomeAr: form.get("welcomeAr"),
        welcomeEn: form.get("welcomeEn"),
        tickerAr: form.get("tickerAr"),
        tickerEn: form.get("tickerEn"),
      },
    });
    setContentOf(null);
    reload();
  };

  const run = async (action: () => Promise<void>) => {
    setPairError(null);
    try {
      await action();
      reload();
    } catch (caught) {
      setPairError(caught instanceof RequestError ? caught.code : "internal");
    }
  };
  const pair = (id: string) =>
    run(async () =>
      setPairing(await api("POST", `/devices/${id}/pairing-code`)),
    );
  const cancelCode = (id: string) =>
    run(() => api("POST", `/devices/${id}/cancel-code`));
  const unpair = async () => {
    await api("POST", `/devices/${unpairing!.id}/unpair`);
    setUnpairing(null);
    reload();
  };

  return (
    <>
      <PageHeader
        title={t("devices")}
        action={<Button onClick={() => setEditing("new")}>{t("add")}</Button>}
      />
      {pairError && <ErrorNote>{errorText(pairError)}</ErrorNote>}
      <Table
        rows={data?.data}
        error={error}
        onRetry={reload}
        columns={[
          { label: t("name"), cell: (d) => d.name },
          { label: t("type"), cell: (d) => t(d.type) },
          { label: t("orientation"), cell: (d) => t(d.orientation) },
          {
            label: t("branch"),
            cell: (d) => {
              const branch = branches.find((b) => b.id === d.branchId);
              return branch ? localName(branch) : "—";
            },
          },
          {
            label: t("status"),
            cell: (d) => (
              <StatusTag
                on={d.isActive && d.isPaired}
                label={t(
                  !d.isActive
                    ? "inactive"
                    : d.isPaired
                      ? "paired"
                      : "notPaired",
                )}
              />
            ),
          },
          {
            label: t("edit"),
            cell: (d) => (
              <div className="flex min-w-44 flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setEditing(d)}>
                  {t("edit")}
                </Button>
                <Button variant="secondary" onClick={() => setContentOf(d)}>
                  {t("content")}
                </Button>
                {d.isActive && (
                  <Button variant="secondary" onClick={() => pair(d.id)}>
                    {t("pair")}
                  </Button>
                )}
                {d.hasPairingCode && (
                  <Button variant="secondary" onClick={() => cancelCode(d.id)}>
                    {t("cancelCode")}
                  </Button>
                )}
                {d.isPaired && (
                  <Button variant="secondary" onClick={() => setUnpairing(d)}>
                    {t("unpair")}
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <Pager
        page={page}
        pageSize={pageSize}
        total={data?.total ?? 0}
        onChange={setPage}
      />
      {editing && (
        <FormDialog
          title={`${t(device ? "edit" : "add")} — ${t("devices")}`}
          onClose={() => setEditing(null)}
          action={save}
        >
          {(fieldError) => (
            <>
              <Field
                label={t("name")}
                name="name"
                defaultValue={device?.name}
                error={fieldError("name")}
                maxLength={120}
                required
              />
              <SelectField
                label={t("type")}
                name="type"
                defaultValue={device?.type ?? "kiosk"}
                options={deviceTypes.map((v) => ({ value: v, label: t(v) }))}
              />
              <SelectField
                label={t("orientation")}
                name="orientation"
                defaultValue={device?.orientation ?? "landscape"}
                options={orientations.map((v) => ({ value: v, label: t(v) }))}
              />
              <SelectField
                label={t("branch")}
                name="branchId"
                defaultValue={device?.branchId}
                error={fieldError("branchId")}
                options={branches.map((b) => ({
                  value: b.id,
                  label: localName(b),
                }))}
                required
              />
              {device && (
                <CheckField
                  label={t("active")}
                  name="isActive"
                  defaultChecked={device.isActive}
                />
              )}
            </>
          )}
        </FormDialog>
      )}
      {contentOf && (
        <FormDialog
          title={`${t("content")} — ${contentOf.name}`}
          onClose={() => setContentOf(null)}
          action={saveContent}
        >
          {(fieldError) => (
            <>
              <fieldset>
                <legend className="text-sm font-medium">{t("sections")}</legend>
                {screenSections.map((section) => (
                  <CheckField
                    key={section}
                    label={t(section)}
                    name="sections"
                    value={section}
                    defaultChecked={contentOf.content.sections.includes(
                      section,
                    )}
                  />
                ))}
                {fieldError("content.sections") && (
                  <ErrorNote>{t("chooseSection")}</ErrorNote>
                )}
              </fieldset>
              {(
                ["welcomeAr", "welcomeEn", "tickerAr", "tickerEn"] as const
              ).map((key) => (
                <Field
                  key={key}
                  label={t(key)}
                  name={key}
                  dir={key.endsWith("Ar") ? "rtl" : "ltr"}
                  hint={key.startsWith("ticker") ? t("tickerHint") : undefined}
                  defaultValue={contentOf.content[key]}
                  error={fieldError(`content.${key}`)}
                  maxLength={key.startsWith("ticker") ? 500 : 120}
                />
              ))}
            </>
          )}
        </FormDialog>
      )}
      {unpairing && (
        <FormDialog
          title={`${t("unpair")} — ${unpairing.name}`}
          submitLabel={t("unpair")}
          onClose={() => setUnpairing(null)}
          action={unpair}
        >
          {() => <p>{t("unpairHint")}</p>}
        </FormDialog>
      )}
      {pairing && (
        <Dialog title={t("pairingCode")} onClose={() => setPairing(null)}>
          <p
            dir="ltr"
            className="mb-4 text-center font-mono text-4xl font-semibold tracking-widest"
          >
            {pairing.pairingCode}
          </p>
          <p className="mb-2 text-sm">{t("pairingHint")}</p>
          <p dir="ltr" className="mb-5 font-mono text-sm">
            {window.location.origin}/screen
          </p>
          <Button
            onClick={() => {
              setPairing(null);
              reload();
            }}
          >
            {t("close")}
          </Button>
        </Dialog>
      )}
    </>
  );
}
