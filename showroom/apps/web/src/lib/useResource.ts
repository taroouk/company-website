import { useCallback, useEffect, useState } from "react";
import { api, RequestError } from "./api";
import { useLive } from "./live";

/** Loads a GET endpoint, and reloads on demand after a change. */
export function useResource<T>(path: string) {
  const [state, setState] = useState<{
    path: string;
    data?: T;
    error?: string;
  }>({ path });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    api<T>("GET", path).then(
      (data) => current && setState({ path, data }),
      (error: unknown) =>
        current &&
        setState({
          path,
          error: error instanceof RequestError ? error.code : "internal",
        }),
    );
    return () => {
      current = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useLive(reload);
  const isCurrent = state.path === path;
  return {
    data: isCurrent ? state.data : undefined,
    error: isCurrent ? state.error : undefined,
    reload,
  };
}
