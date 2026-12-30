import { maxVehiclePhotos, type Vehicle } from "@showroom/shared";
import { useEffect, useRef, useState } from "react";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { shrinkPhoto } from "../lib/photo";
import { Button, Dialog, ErrorNote, UploadButton } from "./ui";

export function CarPhotos({
  vehicle,
  files,
  onClose,
  onChanged,
}: {
  vehicle: Vehicle;
  /** Chosen in the car form, to upload as soon as this opens. */
  files: File[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t, errorText } = useI18n();
  const [ids, setIds] = useState(vehicle.photoIds);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const base = `/vehicles/${vehicle.id}/photos`;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (caught) {
      // Anything but the server's answer means the file could not be read.
      setProblem(
        caught instanceof RequestError ? caught.code : "invalid_image",
      );
    } finally {
      setBusy(false);
      onChanged();
    }
  };
  const upload = (chosen: File[]) =>
    run(async () => {
      for (const file of chosen) {
        const { id } = await api<{ id: string }>(
          "POST",
          base,
          await shrinkPhoto(file),
        );
        setIds((current) => [...current, id]);
      }
    });

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !files.length) return;
    started.current = true;
    void upload(files);
  });

  return (
    <Dialog title={`${t("photos")} — ${vehicle.vin}`} onClose={onClose}>
      <div className="grid gap-4">
        {ids.length === 0 && !busy && (
          <p className="text-muted">{t("noPhotos")}</p>
        )}
        <ul className="grid max-h-80 grid-cols-2 gap-3 overflow-y-auto">
          {ids.map((id) => (
            <li key={id} className="grid gap-1">
              <img
                src={`/api/v1/photos/${id}`}
                alt=""
                className="aspect-4/3 w-full rounded-md object-cover"
              />
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("DELETE", `${base}/${id}`);
                    setIds((current) =>
                      current.filter((other) => other !== id),
                    );
                  })
                }
              >
                {t("remove")}
              </Button>
            </li>
          ))}
        </ul>
        {ids.length < maxVehiclePhotos && (
          <UploadButton
            label={t("uploadPhotos")}
            accept="image/png,image/jpeg,image/webp"
            multiple
            disabled={busy}
            onFiles={(chosen) => void upload(chosen)}
          />
        )}
        {busy && <p role="status">{t("uploading")}</p>}
        {problem && <ErrorNote>{errorText(problem)}</ErrorNote>}
        <Button variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </Dialog>
  );
}
