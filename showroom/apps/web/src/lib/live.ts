import { useEffect, useRef } from "react";

/** `resource` is "*" when anything may have changed. */
export interface LiveEvent {
  resource: string;
  by: string | null;
}

const listeners = new Set<(event: LiveEvent) => void>();
const emit = (event: LiveEvent) => {
  for (const listener of listeners) listener(event);
};

const retryMs = 3_000;

/**
 * Keeps one stream of changes open, reconnecting until the returned function
 * is called.
 */
export function listenLive(open: (signal: AbortSignal) => Promise<Response>) {
  const stop = new AbortController();
  let connected = false;
  void (async () => {
    while (!stop.signal.aborted) {
      try {
        const res = await open(stop.signal);
        if (!res.ok || !res.body) throw new Error("refused");
        // Changes made while disconnected were missed, so load everything.
        if (connected) emit({ resource: "*", by: null });
        connected = true;
        const reader = res.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let text = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const messages = (text + value).split("\n\n");
          text = messages.pop()!;
          for (const message of messages) {
            if (message.startsWith("data: ")) {
              emit(JSON.parse(message.slice(6)) as LiveEvent);
            }
          }
        }
      } catch {
        // The server is restarting or the network dropped; try again.
      }
      await new Promise((done) => setTimeout(done, retryMs));
    }
  })();
  return () => stop.abort();
}

/** Calls `run` shortly after changes, once for a burst of them. */
export function useLive(run: (events: LiveEvent[]) => void) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting: LiveEvent[] = [];
    const listener = (event: LiveEvent) => {
      waiting.push(event);
      timer ??= setTimeout(() => {
        const events = waiting;
        waiting = [];
        timer = undefined;
        latest.current(events);
      }, 300);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      clearTimeout(timer);
    };
  }, []);
}
