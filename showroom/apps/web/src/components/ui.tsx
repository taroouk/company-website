import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from "react";
import { RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { Icon, type IconName } from "./Icon";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  const look = {
    primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700",
    secondary:
      "border border-line bg-white text-ink shadow-xs hover:border-brand-500 hover:bg-brand-50",
    danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  }[variant];
  return (
    <button
      type="button"
      className={`min-h-10 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}

const control =
  "file-input w-full min-h-11 rounded-lg border border-line bg-white px-3 transition-shadow focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none aria-invalid:border-red-600";

function Labelled({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  const note = error ?? hint;
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {note && (
        <p
          id={`${id}-note`}
          className={`text-sm ${error ? "text-red-700" : "text-muted"}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({
  label,
  hint,
  error,
  ...props
}: FieldProps & ComponentProps<"input">) {
  const id = useId();
  return (
    <Labelled {...{ id, label, hint, error }}>
      <input
        id={id}
        className={control}
        aria-invalid={error ? true : undefined}
        aria-describedby={(error ?? hint) ? `${id}-note` : undefined}
        {...props}
      />
    </Labelled>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...props
}: FieldProps & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Labelled {...{ id, label, hint, error }}>
      <textarea
        id={id}
        rows={2}
        className={`${control} field-sizing-content py-2`}
        aria-invalid={error ? true : undefined}
        aria-describedby={(error ?? hint) ? `${id}-note` : undefined}
        {...props}
      />
    </Labelled>
  );
}

export function SelectField({
  label,
  hint,
  error,
  options,
  ...props
}: FieldProps &
  ComponentProps<"select"> & { options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <Labelled {...{ id, label, hint, error }}>
      <select
        id={id}
        className={control}
        aria-invalid={error ? true : undefined}
        aria-describedby={(error ?? hint) ? `${id}-note` : undefined}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Labelled>
  );
}

export function CheckField({
  label,
  ...props
}: { label: string } & ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input type="checkbox" className="size-5 accent-brand-600" {...props} />
      {label}
    </label>
  );
}

/** A file chooser that looks like the button it is. */
export function UploadButton({
  label,
  onFiles,
  className = "",
  ...props
}: Omit<ComponentProps<"input">, "type" | "className" | "onChange"> & {
  label: string;
  onFiles?: (files: File[]) => void;
  className?: string;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <label
        className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm focus-within:outline-2 focus-within:outline-offset-2 hover:bg-brand-700 ${props.disabled ? "pointer-events-none opacity-50" : ""}`}
      >
        <Icon name="upload" />
        {label}
        <input
          {...props}
          type="file"
          className="sr-only"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            if (onFiles) {
              // Cleared, so the same file can be chosen again.
              event.target.value = "";
              if (files.length) onFiles(files);
            } else {
              setChosen(files.map((file) => file.name));
            }
          }}
        />
      </label>
      {chosen.length > 0 && (
        <p dir="auto" className="text-sm break-all text-muted">
          {chosen.join("، ")}
        </p>
      )}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
    >
      {children}
    </p>
  );
}

/** Tracks one submission at a time and keeps the server's error. */
export function useSubmit(action: (form: FormData) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await action(form);
    } catch (caught) {
      setError(
        caught instanceof RequestError ? caught : new RequestError("internal"),
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, onSubmit };
}

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[92dvh] w-[min(30rem,calc(100vw-2rem))] rounded-2xl bg-white p-6 text-ink"
    >
      <h2 id={titleId} className="mb-5 text-xl font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

export function FormDialog({
  title,
  submitLabel,
  onClose,
  action,
  children,
}: {
  title: string;
  submitLabel?: string;
  onClose: () => void;
  action: (form: FormData) => Promise<void>;
  children: (fieldError: (name: string) => string | undefined) => ReactNode;
}) {
  const { t, errorText } = useI18n();
  const { busy, error, onSubmit } = useSubmit(action);
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-4">
        {children((name) =>
          error?.fields[name]
            ? t(name === "branchId" ? "field_branchId" : "field_invalid")
            : undefined,
        )}
        {error && <ErrorNote>{errorText(error.code)}</ErrorNote>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={busy}>
            {submitLabel ?? t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function PageHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {action}
    </div>
  );
}

export function Table<T extends { id: string }>({
  columns,
  rows,
  error,
  onRetry,
}: {
  columns: { label: string; cell: (row: T) => ReactNode }[];
  rows: T[] | undefined;
  error: string | undefined;
  onRetry: () => void;
}) {
  const { t, errorText } = useI18n();
  if (error) {
    return (
      <div className="grid justify-items-start gap-3">
        <ErrorNote>{errorText(error)}</ErrorNote>
        <Button variant="secondary" onClick={onRetry}>
          {t("retry")}
        </Button>
      </div>
    );
  }
  if (!rows) return <Placeholder busy>{t("loading")}</Placeholder>;
  if (!rows.length) return <Placeholder>{t("empty")}</Placeholder>;
  return (
    <div className="card rise overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-line bg-slate-50/80 text-xs text-muted">
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className="px-4 py-3.5 text-start font-semibold whitespace-nowrap"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="border-t border-line transition-colors first:border-t-0 hover:bg-brand-50/50"
            >
              {columns.map((column) => (
                <td key={column.label} className="px-4 py-3 whitespace-nowrap">
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const { t } = useI18n();
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center gap-3 text-sm">
      <Button
        variant="secondary"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {t("previous")}
      </Button>
      <span dir="ltr">
        {page} / {pages}
      </span>
      <Button
        variant="secondary"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        {t("next")}
      </Button>
    </div>
  );
}

export function StatusTag({ on, label }: { on: boolean; label: string }) {
  return <Pill tone={on ? "green" : "gray"}>{label}</Pill>;
}

const tones = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/25",
  blue: "bg-brand-50 text-brand-700 ring-brand-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  gray: "bg-slate-100 text-slate-600 ring-slate-500/20",
};
export type Tone = keyof typeof tones;

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Stands in for a list that is loading or has nothing in it. */
export function Placeholder({
  busy,
  children,
}: {
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="card grid justify-items-center gap-3 px-6 py-14 text-center text-muted">
      <span
        className={`grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 ${busy ? "animate-pulse" : ""}`}
      >
        <Icon name={busy ? "clock" : "inbox"} className="size-7" />
      </span>
      <p className="font-medium">{children}</p>
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
}: {
  label: ReactNode;
  value: ReactNode;
  icon: IconName;
}) {
  return (
    <div className="card rise flex items-start justify-between gap-3 p-5">
      <div className="min-w-0">
        <dt className="text-sm font-medium text-muted">{label}</dt>
        <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
      </div>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <Icon name={icon} className="size-6" />
      </span>
    </div>
  );
}

export function LanguageButton({ className = "" }: { className?: string }) {
  const { lang, toggle } = useI18n();
  return (
    <button
      type="button"
      onClick={toggle}
      lang={lang === "ar" ? "en" : "ar"}
      className={`min-h-10 px-2 text-sm font-medium ${className}`}
    >
      {lang === "ar" ? "English" : "العربية"}
    </button>
  );
}
