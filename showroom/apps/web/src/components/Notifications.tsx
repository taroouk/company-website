import type { Lead, Page, PlatformOverview, User } from "@showroom/shared";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api, openEvents } from "../lib/api";
import { useI18n, type Key } from "../lib/i18n";
import { listenLive, useLive, type LiveEvent } from "../lib/live";
import { Icon, type IconName } from "./Icon";

interface Notice {
  id: number;
  icon: IconName;
  title: string;
  detail?: string;
  to: string;
}

const toastMs = 8_000;
const kept = 20;
const remindMs = 60_000;

/** What someone else changing each kind of thing is announced as. */
const changes: Record<
  string,
  { title: Key; icon: IconName; to: string; admin?: boolean }
> = {
  vehicles: { title: "changed_vehicles", icon: "cars", to: "/inventory" },
  branches: { title: "changed_branches", icon: "pin", to: "/branches" },
  users: { title: "changed_users", icon: "team", to: "/users", admin: true },
  devices: {
    title: "changed_devices",
    icon: "screen",
    to: "/devices",
    admin: true,
  },
  dealership: {
    title: "changed_dealership",
    icon: "building",
    to: "/showroom",
    admin: true,
  },
};

function beep() {
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.15, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.4);
    tone.onended = () => void audio.close();
  } catch {
    // No sound is not worth an error.
  }
}

/** Holds the live connection of a signed-in page and announces what is new. */
export function Notifications({ user }: { user: User }) {
  const { t } = useI18n();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [toasts, setToasts] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [allowed, setAllowed] = useState(
    () => "Notification" in window && Notification.permission,
  );
  const next = useRef(0);
  // Customers already seen, with who had them.
  const leads = useRef<Map<string, string | null> | null>(null);
  const counts = useRef<{ messages: number; pending: number } | null>(null);

  const announce = (notice: Omit<Notice, "id">) => {
    const made = { ...notice, id: ++next.current };
    setNotices((all) => [made, ...all].slice(0, kept));
    setToasts((all) => [...all, made].slice(-3));
    setUnread((n) => n + 1);
    setTimeout(
      () => setToasts((all) => all.filter((other) => other.id !== made.id)),
      toastMs,
    );
    beep();
    if (allowed === "granted" && document.hidden) {
      new Notification(made.title, {
        body: made.detail,
        icon: "/techno-icon.png",
      });
    }
  };

  const checkLeads = async () => {
    const { data } = await api<Page<Lead>>("GET", "/leads?page=1&pageSize=20");
    const known = leads.current;
    leads.current = new Map(data.map((lead) => [lead.id, lead.assignedTo]));
    if (!known) return;
    for (const lead of data) {
      const mine = lead.assignedTo === user.id;
      const added = !known.has(lead.id);
      // Not the one you took yourself.
      const handed =
        !added && mine && !lead.acceptedAt && known.get(lead.id) !== user.id;
      if (added || handed) {
        announce({
          icon: "reception",
          title: t(
            mine
              ? "newCustomerForYou"
              : user.role === "sales"
                ? "customerWaiting"
                : "newCustomer",
          ),
          detail: [lead.name, lead.phone].filter(Boolean).join(" — "),
          to: "/leads",
        });
      }
    }
  };

  const checkPlatform = async () => {
    const data = await api<PlatformOverview>("GET", "/platform/overview");
    const known = counts.current;
    counts.current = {
      messages: data.newMessages,
      pending: data.dealerships.pending,
    };
    if (!known) return;
    if (data.newMessages > known.messages) {
      announce({ icon: "message", title: t("newMessage"), to: "/messages" });
    }
    if (data.dealerships.pending > known.pending) {
      announce({
        icon: "building",
        title: t("newShowroomRequest"),
        to: "/dealerships",
      });
    }
  };

  const check = () =>
    // A failed look is repeated at the next change.
    void (user.isPlatform ? checkPlatform() : checkLeads()).catch(() => {});

  useEffect(() => {
    check();
    return listenLive((signal) => openEvents(signal));
    // Connects once for the signed-in user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sales are reminded for as long as a customer of theirs waits.
  const remind = useRef(() => {});
  useEffect(() => {
    remind.current = () =>
      void api<Page<Lead>>("GET", "/leads?page=1&pageSize=20&status=new")
        .then(({ data }) => {
          const waiting = data.filter((lead) => !lead.acceptedAt);
          if (waiting.length) {
            announce({
              icon: "clock",
              title: t("stillWaiting"),
              detail: waiting.map((lead) => lead.name).join("، "),
              to: "/leads",
            });
          }
        })
        .catch(() => {});
  });
  useEffect(() => {
    if (user.role !== "sales") return;
    const timer = setInterval(() => remind.current(), remindMs);
    return () => clearInterval(timer);
  }, [user.role]);

  useLive((events: LiveEvent[]) => {
    check();
    if (user.isPlatform) return;
    const others = new Set(
      events.filter((e) => e.by && e.by !== user.id).map((e) => e.resource),
    );
    for (const resource of others) {
      const change = changes[resource];
      if (change && (!change.admin || user.role === "admin")) {
        announce({ icon: change.icon, title: t(change.title), to: change.to });
      }
    }
  });

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${t("notifications")} (${unread})`}
        onClick={() => {
          setOpen(!open);
          setUnread(0);
        }}
        className="relative grid size-11 place-items-center rounded-xl border border-line bg-white shadow-xs hover:border-brand-500"
      >
        <Icon name="bell" />
        {unread > 0 && (
          <span className="absolute -end-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="card rise absolute end-0 top-13 z-30 grid max-h-[70dvh] w-80 gap-1 overflow-y-auto p-2">
          {allowed === "default" && (
            <button
              type="button"
              onClick={() =>
                void Notification.requestPermission().then(setAllowed)
              }
              className="rounded-lg bg-brand-50 p-3 text-sm font-semibold text-brand-700"
            >
              {t("allowNotifications")}
            </button>
          )}
          {!notices.length && (
            <p className="p-4 text-center text-sm text-muted">
              {t("noNotifications")}
            </p>
          )}
          {notices.map((notice) => (
            <NoticeLink
              key={notice.id}
              notice={notice}
              onClick={() => setOpen(false)}
            />
          ))}
        </div>
      )}
      <div
        role="status"
        className="fixed end-4 bottom-4 z-40 grid w-[min(22rem,calc(100vw-2rem))] gap-2"
      >
        {toasts.map((notice) => (
          <div key={notice.id} className="card rise border-brand-500 p-1">
            <NoticeLink
              notice={notice}
              onClick={() =>
                setToasts((all) => all.filter((n) => n.id !== notice.id))
              }
            />
          </div>
        ))}
      </div>
    </>
  );
}

function NoticeLink({
  notice,
  onClick,
}: {
  notice: Notice;
  onClick: () => void;
}) {
  return (
    <Link
      to={notice.to}
      onClick={onClick}
      className="flex items-start gap-3 rounded-lg p-3 text-sm hover:bg-brand-50"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
        <Icon name={notice.icon} />
      </span>
      <span className="min-w-0">
        <strong className="block font-semibold">{notice.title}</strong>
        {notice.detail && <bdi className="text-muted">{notice.detail}</bdi>}
      </span>
    </Link>
  );
}
