import {
  carCategories,
  carConditions,
  vehicleStatuses,
  type Branch,
  type Color,
  type InventorySummary,
  type Page,
  type StatusChange,
  type Trim,
  type Vehicle,
} from "@showroom/shared";
import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { CarPhotos } from "../components/CarPhotos";
import { ImportCars } from "../components/ImportCars";
import {
  Button,
  CheckField,
  Dialog,
  Field,
  FormDialog,
  PageHeader,
  Pager,
  Pill,
  SelectField,
  StatCard,
  Table,
  UploadButton,
} from "../components/ui";
import { api } from "../lib/api";
import { numberOrNull } from "../lib/form";
import { useI18n } from "../lib/i18n";
import { useSession } from "../lib/session";
import { useResource } from "../lib/useResource";

const pageSize = 25;
const statusTone = {
  available: "green",
  reserved: "amber",
  sold: "gray",
  in_transit: "blue",
} as const;
const noFilters = {
  q: "",
  branchId: "",
  category: "",
  condition: "",
  status: "",
};

export const trimLabel = (trim: Trim) =>
  `${trim.make} ${trim.model} ${trim.name} ${trim.year}`;

export function Inventory() {
  const { t, localName } = useI18n();
  const me = useSession().user;
  const isAdmin = me?.role === "admin";
  const [photosOf, setPhotosOf] = useState<{
    vehicle: Vehicle;
    files: File[];
  } | null>(null);
  const [typed, setTyped] = useState("");
  const [filters, setFilters] = useState(noFilters);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Vehicle | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [historyOf, setHistoryOf] = useState<Vehicle | null>(null);

  const filter = (change: Partial<typeof noFilters>) => {
    setFilters((current) => ({ ...current, ...change }));
    setPage(1);
  };
  // Search once typing pauses, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => ({ ...current, q: typed }));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const query = new URLSearchParams(
    Object.entries({ ...filters, page: `${page}`, pageSize: `${pageSize}` })
      // An empty filter means "all", which the API expects to be left out.
      .filter(([, value]) => value),
  );
  const { data, error, reload } = useResource<Page<Vehicle>>(
    `/vehicles?${query}`,
  );
  const summary = useResource<InventorySummary>("/inventory/summary");
  const branches = useResource<Branch[]>("/branches").data ?? [];
  const colors = useResource<Color[]>("/catalog/colors").data ?? [];

  const branchOptions = branches.map((b) => ({
    value: b.id,
    label: localName(b),
  }));
  const all = { value: "", label: t("all") };

  return (
    <>
      <PageHeader
        title={t("inventory")}
        action={
          isAdmin && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setImporting(true)}>
                {t("importCars")}
              </Button>
              <Button onClick={() => setEditing("new")}>{t("add")}</Button>
            </div>
          )
        }
      />
      {summary.data && (
        <dl className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon="cars"
            label={t("inStock")}
            value={summary.data.total}
          />
          {summary.data.byBranch.map((b) => (
            <StatCard
              key={b.id}
              icon="pin"
              label={localName(b)}
              value={b.count}
            />
          ))}
        </dl>
      )}
      <div className="card mb-4 grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field
          label={t("searchCars")}
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          maxLength={80}
        />
        <SelectField
          label={t("branch")}
          value={filters.branchId}
          onChange={(e) => filter({ branchId: e.target.value })}
          options={[all, ...branchOptions]}
        />
        <SelectField
          label={t("category")}
          value={filters.category}
          onChange={(e) => filter({ category: e.target.value })}
          options={[
            all,
            ...carCategories.map((c) => ({
              value: c,
              label: t(`category_${c}`),
            })),
          ]}
        />
        <SelectField
          label={t("condition")}
          value={filters.condition}
          onChange={(e) => filter({ condition: e.target.value })}
          options={[
            all,
            ...carConditions.map((c) => ({
              value: c,
              label: t(`condition_${c}`),
            })),
          ]}
        />
        <SelectField
          label={t("status")}
          value={filters.status}
          onChange={(e) => filter({ status: e.target.value })}
          options={[
            all,
            ...vehicleStatuses.map((s) => ({
              value: s,
              label: t(`status_${s}`),
            })),
          ]}
        />
      </div>
      <Table
        rows={data?.data}
        error={error}
        onRetry={reload}
        columns={[
          {
            label: t("car"),
            cell: (v) => (
              <>
                <bdi className="block">
                  <strong className="font-semibold">
                    {v.make} {v.model}
                  </strong>{" "}
                  {v.trimName} {v.year}
                </bdi>
                <bdi className="font-mono text-muted">{v.vin}</bdi>
                {v.vin.startsWith("TEST0") && (
                  <span className="ms-2 rounded bg-amber-300 px-1.5 text-xs font-semibold">
                    {t("sampleData")}
                  </span>
                )}
              </>
            ),
          },
          {
            label: t("photos"),
            cell: (v) => {
              const first = v.photoIds[0];
              const picture = first ? (
                <img
                  src={`/api/v1/photos/${first}`}
                  alt=""
                  className="h-11 w-16 min-w-16 rounded-lg object-cover"
                />
              ) : null;
              // Staff change the photos of the cars in their own branch.
              if (!isAdmin && v.branchId !== me?.branchId) {
                return picture ?? "—";
              }
              return (
                <Button
                  variant={first ? "secondary" : "primary"}
                  aria-label={`${t("photos")}: ${v.vin}`}
                  onClick={() => setPhotosOf({ vehicle: v, files: [] })}
                  className="flex items-center gap-2"
                >
                  {picture ?? <Icon name="upload" />}
                  {first ? v.photoIds.length : t("uploadPhotos")}
                </Button>
              );
            },
          },
          {
            label: t("status"),
            cell: (v) => (
              <button
                type="button"
                title={t("history")}
                onClick={() => setHistoryOf(v)}
                className="min-h-10"
              >
                <Pill tone={statusTone[v.status]}>
                  {t(`status_${v.status}`)}
                </Pill>
              </button>
            ),
          },
          {
            label: t("branch"),
            cell: (v) =>
              localName({ nameAr: v.branchNameAr, nameEn: v.branchNameEn }),
          },
          {
            label: t("exteriorColor"),
            cell: (v) => (
              <ColorName
                color={colors.find((c) => c.id === v.exteriorColorId)}
              />
            ),
          },
          { label: t("condition"), cell: (v) => t(`condition_${v.condition}`) },
          { label: t("cashPrice"), cell: (v) => <Price value={v.cashPrice} /> },
          ...(isAdmin
            ? [
                {
                  label: t("edit"),
                  cell: (v: Vehicle) => (
                    <Button variant="secondary" onClick={() => setEditing(v)}>
                      {t("edit")}
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      <Pager
        page={page}
        pageSize={pageSize}
        total={data?.total ?? 0}
        onChange={setPage}
      />
      {editing && (
        <VehicleForm
          vehicle={editing === "new" ? null : editing}
          branches={branchOptions}
          colors={colors}
          onClose={() => setEditing(null)}
          onSaved={(saved, files) => {
            setEditing(null);
            // The car is saved first, so a bad photo cannot lose it.
            if (files.length) setPhotosOf({ vehicle: saved, files });
            reload();
            summary.reload();
          }}
        />
      )}
      {photosOf && (
        <CarPhotos
          vehicle={photosOf.vehicle}
          files={photosOf.files}
          onClose={() => setPhotosOf(null)}
          onChanged={reload}
        />
      )}
      {importing && (
        <ImportCars
          branches={branches.filter((b) => b.isActive)}
          onClose={() => setImporting(false)}
          onImported={() => {
            reload();
            summary.reload();
          }}
        />
      )}
      {historyOf && (
        <History vehicle={historyOf} onClose={() => setHistoryOf(null)} />
      )}
    </>
  );
}

function ColorName({ color }: { color: Color | undefined }) {
  const { localName } = useI18n();
  if (!color) return "—";
  return (
    <span className="inline-flex items-center gap-2">
      <span
        style={{ background: color.hex }}
        className="size-4 rounded-full border border-line"
      />
      {localName(color)}
    </span>
  );
}

function Price({ value }: { value: number }) {
  const { t } = useI18n();
  return (
    <>
      <bdi>{value.toLocaleString("en-US")}</bdi> {t("egp")}
    </>
  );
}

function VehicleForm({
  vehicle,
  branches,
  colors,
  onClose,
  onSaved,
}: {
  vehicle: Vehicle | null;
  branches: { value: string; label: string }[];
  colors: Color[];
  onClose: () => void;
  onSaved: (vehicle: Vehicle, files: File[]) => void;
}) {
  const { t, localName, errorText } = useI18n();
  const trims = useResource<Trim[]>("/catalog/trims");
  const title = `${t(vehicle ? "edit" : "add")} — ${t("car")}`;
  const colorOptions = colors.map((c) => ({
    value: `${c.id}`,
    label: localName(c),
  }));

  const save = async (form: FormData) => {
    const body = {
      trimId: form.get("trimId"),
      branchId: form.get("branchId"),
      vin: form.get("vin"),
      exteriorColorId: Number(form.get("exteriorColorId")),
      interiorColorId: Number(form.get("interiorColorId")),
      mileageKm: Number(form.get("mileageKm")),
      condition: form.get("condition"),
      isCertified: form.has("isCertified"),
      cashPrice: Number(form.get("cashPrice")),
      installmentPrice: numberOrNull(form, "installmentPrice"),
      status: form.get("status"),
    };
    const saved = await (vehicle
      ? api<Vehicle>("PATCH", `/vehicles/${vehicle.id}`, body)
      : api<Vehicle>("POST", "/vehicles", body));
    const files = (form.getAll("photos") as File[]).filter((f) => f.size > 0);
    onSaved(saved, files);
  };

  // The form's starting values depend on the models, so wait for them.
  if (!trims.data?.length) {
    return (
      <Dialog title={title} onClose={onClose}>
        <p className="mb-5">
          {trims.error
            ? errorText(trims.error)
            : t(trims.data ? "addModelFirst" : "loading")}
        </p>
        <Button variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </Dialog>
    );
  }
  return (
    <FormDialog title={title} onClose={onClose} action={save}>
      {(fieldError) => (
        <>
          <UploadButton
            label={t("uploadPhotos")}
            name="photos"
            accept="image/png,image/jpeg,image/webp"
            multiple
          />
          <SelectField
            label={t("model")}
            name="trimId"
            defaultValue={vehicle?.trimId}
            options={trims.data!.map((trim) => ({
              value: trim.id,
              label: trimLabel(trim),
            }))}
          />
          <Field
            label={t("vin")}
            hint={t("vinHint")}
            name="vin"
            dir="ltr"
            autoComplete="off"
            defaultValue={vehicle?.vin}
            error={fieldError("vin")}
            minLength={17}
            maxLength={17}
            required
          />
          <SelectField
            label={t("branch")}
            name="branchId"
            defaultValue={vehicle?.branchId}
            // Or saving a sold car would move it out of its deleted branch.
            options={
              !vehicle || branches.some((b) => b.value === vehicle.branchId)
                ? branches
                : [
                    ...branches,
                    {
                      value: vehicle.branchId,
                      label: localName({
                        nameAr: vehicle.branchNameAr,
                        nameEn: vehicle.branchNameEn,
                      }),
                    },
                  ]
            }
          />
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              label={t("exteriorColor")}
              name="exteriorColorId"
              defaultValue={vehicle?.exteriorColorId}
              options={colorOptions}
            />
            <SelectField
              label={t("interiorColor")}
              name="interiorColorId"
              defaultValue={vehicle?.interiorColorId}
              options={colorOptions}
            />
            <SelectField
              label={t("condition")}
              name="condition"
              defaultValue={vehicle?.condition}
              options={carConditions.map((c) => ({
                value: c,
                label: t(`condition_${c}`),
              }))}
            />
            <Field
              label={t("mileage")}
              name="mileageKm"
              type="number"
              min={0}
              defaultValue={vehicle?.mileageKm ?? 0}
              error={fieldError("mileageKm")}
              required
            />
            <Field
              label={t("cashPrice")}
              name="cashPrice"
              type="number"
              min={1}
              step="any"
              defaultValue={vehicle?.cashPrice}
              error={fieldError("cashPrice")}
              required
            />
            <Field
              label={t("installmentPrice")}
              name="installmentPrice"
              type="number"
              min={1}
              step="any"
              defaultValue={vehicle?.installmentPrice ?? ""}
              error={fieldError("installmentPrice")}
            />
          </div>
          <SelectField
            label={t("status")}
            name="status"
            defaultValue={vehicle?.status}
            options={vehicleStatuses.map((s) => ({
              value: s,
              label: t(`status_${s}`),
            }))}
          />
          <CheckField
            label={t("certified")}
            name="isCertified"
            defaultChecked={vehicle?.isCertified}
          />
        </>
      )}
    </FormDialog>
  );
}

function History({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const { data, error, reload } = useResource<StatusChange[]>(
    `/vehicles/${vehicle.id}/history`,
  );
  return (
    <Dialog title={`${t("history")} — ${vehicle.vin}`} onClose={onClose}>
      <Table
        rows={data}
        error={error}
        onRetry={reload}
        columns={[
          { label: t("status"), cell: (h) => t(`status_${h.toStatus}`) },
          { label: t("changedBy"), cell: (h) => h.changedBy ?? "—" },
          {
            label: t("date"),
            cell: (h) =>
              new Date(h.changedAt).toLocaleString(
                lang === "ar" ? "ar-EG" : "en-GB",
                { dateStyle: "medium", timeStyle: "short" },
              ),
          },
        ]}
      />
      <div className="mt-5 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </Dialog>
  );
}
