import {
  importColumns,
  maxImportRows,
  type Branch,
  type ImportColumn,
  type ImportResult,
} from "@showroom/shared";
import { useState } from "react";
import { api, RequestError } from "../lib/api";
import { parseCsv, readText } from "../lib/csv";
import { useI18n } from "../lib/i18n";
import { Button, Dialog, ErrorNote } from "./ui";

export function ImportCars({
  branches,
  onClose,
  onImported,
}: {
  branches: Branch[];
  onClose: () => void;
  onImported: () => void;
}) {
  const { t, localName, errorText } = useI18n();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const heading = (column: ImportColumn) => t(`column_${column}`);

  const template = () => {
    const example = [
      ...["Toyota", "Corolla", "1.6 Elite", "2025", "sedan"],
      branches[0] ? localName(branches[0]) : "",
      ...["JTDBR32E720000001", t("exampleColor"), t("exampleColor")],
      ...["0", "new", "1500000", "", "available"],
    ];
    const csv = [importColumns.map(heading), example]
      .map((row) => row.map((v) => `"${v.replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const link = document.createElement("a");
    // The mark at the start tells Excel the Arabic is UTF-8.
    link.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv" }),
    );
    link.download = "cars.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const upload = async (file: File) => {
    setResult(null);
    setProblem(null);
    const [header = [], ...lines] = parseCsv(await readText(file));
    // Columns are matched by their heading, so their order does not matter.
    const columns = header.map((title) =>
      importColumns.find((column) =>
        [column, heading(column)].includes(title.trim()),
      ),
    );
    if (!lines.length || !columns.includes("vin")) {
      return setProblem("bad_sheet");
    }
    if (lines.length > maxImportRows) return setProblem("sheet_too_long");
    const rows = lines.map((cells) =>
      Object.fromEntries(
        columns.flatMap((column, i) =>
          column ? [[column, cells[i] ?? ""]] : [],
        ),
      ),
    );
    setBusy(true);
    try {
      const outcome = await api<ImportResult>("POST", "/vehicles/import", {
        rows,
      });
      setResult(outcome);
      if (outcome.added) onImported();
    } catch (caught) {
      setProblem(caught instanceof RequestError ? caught.code : "internal");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={t("importCars")} onClose={onClose}>
      <div className="grid gap-4 text-sm">
        <p>{t("importHint")}</p>
        <Button variant="secondary" onClick={template}>
          {t("downloadTemplate")}
        </Button>
        <label className="grid gap-1.5 font-medium">
          {t("chooseSheet")}
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared, so the same file can be chosen again once fixed.
              event.target.value = "";
              if (file) void upload(file);
            }}
            className="min-h-11 rounded-md border border-neutral-300 p-2 font-normal"
          />
        </label>
        {busy && <p>{t("loading")}</p>}
        {problem && <ErrorNote>{errorText(problem)}</ErrorNote>}
        {result && !result.problems.length && (
          <p role="status" className="font-semibold">
            {t("imported")}: {result.added}
          </p>
        )}
        {result && result.problems.length > 0 && (
          <div role="alert">
            <p className="mb-2 font-semibold text-red-700">
              {t("importRefused")}
            </p>
            <ul className="max-h-48 overflow-y-auto">
              {result.problems.map((p, i) => (
                <li key={i}>
                  {t("line")} {p.line}: {heading(p.column)} —{" "}
                  {t(`reason_${p.reason}`)}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </Dialog>
  );
}
