import {
  messageStatuses,
  type Page,
  type WebsiteMessage,
} from "@showroom/shared";
import { useState } from "react";
import {
  Button,
  ErrorNote,
  PageHeader,
  Pager,
  SelectField,
  StatusTag,
} from "../components/ui";
import { api, RequestError } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useResource } from "../lib/useResource";

const pageSize = 20;

export function Messages() {
  const { t, lang, errorText } = useI18n();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error, reload } = useResource<Page<WebsiteMessage>>(
    `/website/messages?page=${page}&pageSize=${pageSize}${status && `&status=${status}`}`,
  );

  const mark = async (message: WebsiteMessage) => {
    setProblem(null);
    try {
      await api("PATCH", `/website/messages/${message.id}`, {
        status: message.status === "new" ? "replied" : "new",
      });
      reload();
    } catch (caught) {
      setProblem(caught instanceof RequestError ? caught.code : "internal");
    }
  };

  const failure = problem ?? error;
  return (
    <>
      <PageHeader
        title={t("messages")}
        action={
          <Button variant="secondary" onClick={reload}>
            {t("refresh")}
          </Button>
        }
      />
      <div className="mb-5 max-w-60">
        <SelectField
          label={t("status")}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          options={[
            { value: "", label: t("all") },
            ...messageStatuses.map((value) => ({
              value,
              label: t(`status_${value}`),
            })),
          ]}
        />
      </div>
      {failure && <ErrorNote>{errorText(failure)}</ErrorNote>}
      {!data && !error && <p className="text-neutral-600">{t("loading")}</p>}
      {data?.data.length === 0 && (
        <p className="text-neutral-600">{t("empty")}</p>
      )}
      <ul className="grid max-w-3xl gap-4">
        {data?.data.map((message) => (
          <li
            key={message.id}
            className="grid gap-3 rounded-lg border border-neutral-200 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{message.name}</h2>
              <StatusTag
                on={message.status === "new"}
                label={t(`status_${message.status}`)}
              />
            </div>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
              <a
                href={`mailto:${message.email}`}
                dir="ltr"
                className="underline"
              >
                {message.email}
              </a>
              {message.phone && (
                <a
                  href={`tel:${message.phone}`}
                  dir="ltr"
                  className="underline"
                >
                  {message.phone}
                </a>
              )}
              <time dateTime={message.createdAt}>
                {new Date(message.createdAt).toLocaleString(
                  lang === "ar" ? "ar-EG" : "en-GB",
                  { dateStyle: "medium", timeStyle: "short" },
                )}
              </time>
            </p>
            {message.topic && (
              <p className="text-sm font-medium">
                {t("topic")}: {message.topic}
              </p>
            )}
            <p dir="auto" className="break-words whitespace-pre-wrap">
              {message.message}
            </p>
            <Button
              variant="secondary"
              className="justify-self-start"
              onClick={() => mark(message)}
            >
              {t(message.status === "new" ? "markReplied" : "markNew")}
            </Button>
          </li>
        ))}
      </ul>
      <Pager
        page={page}
        pageSize={pageSize}
        total={data?.total ?? 0}
        onChange={setPage}
      />
    </>
  );
}
