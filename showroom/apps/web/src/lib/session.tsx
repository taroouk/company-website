import type { Session, User } from "@showroom/shared";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  api,
  refreshSession,
  setAccessToken,
  setSignedOutHandler,
} from "./api";

type Status = "loading" | "offline" | "ready";
interface SessionState {
  status: Status;
  user: User | null;
  restore: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
}

const Context = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);

  const restore = useCallback(() => {
    refreshSession().then(
      (session) => {
        setUser(session?.user ?? null);
        setStatus("ready");
      },
      // The session may still be valid, so don't send the user to sign in.
      () => setStatus("offline"),
    );
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => setUser(null));
    restore();
  }, [restore]);

  const value = useMemo<SessionState>(
    () => ({
      status,
      user,
      restore,
      setUser,
      signIn: async (email, password) => {
        const session = await api<Session>("POST", "/auth/login", {
          email,
          password,
        });
        setAccessToken(session.accessToken);
        setUser(session.user);
      },
      signOut: async () => {
        await api("POST", "/auth/logout");
        setAccessToken(null);
        setUser(null);
      },
    }),
    [status, user, restore],
  );

  return <Context value={value}>{children}</Context>;
}

export function useSession() {
  const value = use(Context);
  if (!value) throw new Error("SessionProvider is missing");
  return value;
}
