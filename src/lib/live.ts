import { supabase } from "./supabase";
import type { RealtimeChannel } from "@supabase/supabase-js";
export const liveEvent = "kesar:live";
export function connectMemberLive(user: string) {
  let channel: RealtimeChannel | undefined,
    closed = false;
  let connecting = false;
  async function connect() {
    if (
      closed ||
      connecting ||
      document.hidden ||
      !navigator.onLine ||
      channel ||
      !supabase
    )
      return;
    connecting = true;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || session.user.id !== user) return;
      await supabase.realtime.setAuth(session.access_token);
      if (closed || document.hidden || !navigator.onLine || channel) return;
      channel = supabase
        .channel("member:" + user, { config: { private: true } })
        .on("broadcast", { event: "invalidate" }, ({ payload }) =>
          window.dispatchEvent(new CustomEvent(liveEvent, { detail: payload })),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED")
            window.dispatchEvent(
              new CustomEvent(liveEvent, { detail: { kind: "resume" } }),
            );
        });
    } catch {
      /* Slow refresh remains available when live transport cannot connect. */
    } finally {
      connecting = false;
    }
  }
  function visibility() {
    if (document.hidden || !navigator.onLine) {
      if (channel) void supabase?.removeChannel(channel);
      channel = undefined;
    } else connect();
  }
  connect();
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("online", visibility);
  window.addEventListener("offline", visibility);
  return () => {
    closed = true;
    if (channel) void supabase?.removeChannel(channel);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("online", visibility);
    window.removeEventListener("offline", visibility);
  };
}
// Coalesce bursts, serialize reads, pause when hidden and keep a jittered slow
// fallback for missed events/reconnects. One socket is shared by the whole app.
export function watchRefresh(
  read: () => Promise<unknown>,
  accept: (detail: { kind?: string; route?: string }) => boolean = () => true,
) {
  let closed = false,
    running = false,
    again = false,
    timer: number | undefined;
  async function run() {
    if (closed || document.hidden || !navigator.onLine) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      await read();
    } catch {
      /* Screens own their error state. */
    } finally {
      running = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  }
  function schedule() {
    if (closed || timer !== undefined) return;
    timer = window.setTimeout(() => {
      timer = undefined;
      void run();
    }, 250);
  }
  function signal(e: Event) {
    const d = (e as CustomEvent).detail ?? { kind: "resume" };
    if (accept(d) || d.kind === "resume") schedule();
  }
  function resume() {
    if (!document.hidden) schedule();
  }
  const fallback = window.setInterval(
    () => void run(),
    60000 + Math.round(Math.random() * 15000),
  );
  window.addEventListener(liveEvent, signal);
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
  void run();
  return () => {
    closed = true;
    clearInterval(fallback);
    clearTimeout(timer);
    window.removeEventListener(liveEvent, signal);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("online", resume);
  };
}
