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

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "secondary" }) {
  const look =
    variant === "primary"
      ? "bg-black text-white hover:bg-neutral-800"
      : "border border-neutral-300 bg-white hover:bg-neutral-100";
  return (
    <button
      type="button"
      className={`min-h-10 rounded-md px-4 text-sm font-medium whitespace-nowrap disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}

const control =
  "w-full min-h-11 rounded-md border border-neutral-300 bg-white px-3 aria-invalid:border-red-600";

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
          className={`text-sm ${error ? "text-red-700" : "text-neutral-600"}`}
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
      <input type="checkbox" className="size-5 accent-black" {...props} />
      {label}
    </label>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm font-medium text-red-700">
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
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg p-6"
    >
      <h2 id={titleId} className="mb-5 text-lg font-semibold">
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
    <div className="mb-6 flex min-h-10 items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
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
  if (!rows) return <p className="text-neutral-600">{t("loading")}</p>;
  if (!rows.length) return <p className="text-neutral-600">{t("empty")}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-neutral-600">
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className="px-4 py-3 text-start font-medium whitespace-nowrap"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-neutral-200">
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
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`size-2 rounded-full border border-black ${on ? "bg-black" : ""}`}
      />
      {label}
    </span>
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
