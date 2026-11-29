import { registerPush, browserCredentials } from "./lib/push-registration";
import { useEffect, useState } from "react";
import { Bell, BellOff, Check } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { supabase } from "./lib/supabase";
import { vapidPublicKey } from "./lib/push-key";
import { browserPushSupported } from "./lib/push";
import {
  disableNativePush,
  enableNativePush,
  isAndroid,
  nativePush,
  syncNativePush,
} from "./lib/native-push";
import { Skeleton } from "./Account";
import "./notifications.css";

import type { Notice, NotificationsState } from "./lib/notifications";

export function Notifications({
  user,
  go,
  state,
}: {
  user: string;
  go: (route: string) => void;
  state: NotificationsState;
}) {
  const [enabled, setEnabled] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (isAndroid()) {
      void nativePush
        .status({ user })
        .then(async (state) => {
          if (state.status === "ready") await syncNativePush(user);
          if (active) {
            setEnabled(state.status === "ready");
            setChecking(false);
          }
        })
        .catch(() => {
          if (active) setChecking(false);
        });
    } else if (browserPushSupported()) {
      void navigator.serviceWorker
        .getRegistration()
        .then(async (registration) => {
          const sub = await registration?.pushManager.getSubscription();
          let registered = false;
          if (sub) {
            const { data, error } = await supabase!
              .from("kesar_web_push")
              .select("endpoint")
              .eq("endpoint", sub.endpoint)
              .eq("user_id", user)
              .maybeSingle();
            if (error) throw error;
            if (data) {
              await registerPush(user, browserCredentials(sub));
              registered = true;
            }
          }
          if (active) {
            setEnabled(registered);
            setChecking(false);
          }
        })
        .catch(() => {
          if (active) setChecking(false);
        });
    } else {
      void Promise.resolve().then(() => {
        if (active) setChecking(false);
      });
    }
    return () => {
      active = false;
    };
  }, [user]);
  async function toggle() {
    if ((!browserPushSupported() && !isAndroid()) || busy) return;
    setBusy(true);
    setError("");
    try {
      if (isAndroid()) {
        if (enabled) await disableNativePush(user);
        else await enableNativePush(user);
        setEnabled(!enabled);
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration)
        throw new Error(
          "Push needs the installed web app or a supported secure browser.",
        );
      const existing = await registration.pushManager.getSubscription();
      if (enabled) {
        if (existing) {
          const { error } = await supabase!
            .from("kesar_web_push")
            .delete()
            .eq("user_id", user)
            .eq("endpoint", existing.endpoint);
          if (error) throw error;
          await existing.unsubscribe();
        }
        setEnabled(false);
      } else {
        if ((await Notification.requestPermission()) !== "granted")
          throw new Error(
            "Allow notifications in your browser settings to enable push.",
          );
        const subscribe = () =>
          registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: vapidPublicKey,
          });
        let subscription = existing ?? (await subscribe());
        try {
          await registerPush(user, browserCredentials(subscription));
        } catch (error) {
          // A browser can retain a former account's subscription. Rotate it;
          // never transfer another account's row or discard it on a network error.
          if ((error as { code?: string }).code !== "42501") throw error;
          await subscription.unsubscribe();
          subscription = await subscribe();
          await registerPush(user, browserCredentials(subscription));
        }
        setEnabled(true);
      }
    } catch (e) {
      setError(
        (e as { message?: string }).message ??
          "Could not change notifications. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function open(item: Notice) {
    if (!item.read_at) {
      const { error } = await supabase!
        .from("kesar_notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", item.id);
      if (error) {
        setError(error.message);
        return;
      }
      await state.refresh();
    }
    go(item.route);
  }
  async function markAll() {
    const { error } = await supabase!
      .from("kesar_notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .eq("recipient", user);
    if (error) setError(error.message);
    else await state.refresh();
  }
  return (
    <section className="notification-page">
      <div className="notification-heading">
        <div>
          <h1>Notifications</h1>
          <p>Updates from your conversations.</p>
        </div>
        {state.items?.some((item) => !item.read_at) && (
          <button className="soft" onClick={() => void markAll()}>
            <Check size={16} /> Mark all read
          </button>
        )}
      </div>
      <div className="surface push-settings">
        <div className="push-icon">
          {enabled ? <Bell size={20} /> : <BellOff size={20} />}
        </div>
        <div>
          <b>Push notifications</b>
          <p>
            {Capacitor.isNativePlatform()
              ? "Kesar checks for messages every 30 seconds to 5 minutes while its connection notification is active, backing off when quiet or offline. Android 15 and newer limit background checks to six hours per day."
              : browserPushSupported()
                ? "Get message alerts even when Kesar is closed."
                : "Push notifications are unavailable in this browser. Your updates still appear here."}
          </p>
        </div>
        {(browserPushSupported() || isAndroid()) && (
          <button
            className="soft"
            disabled={busy || checking}
            onClick={() => void toggle()}
          >
            {busy
              ? "Updating…"
              : checking
                ? "Checking…"
                : enabled
                  ? "Turn off"
                  : "Turn on"}
          </button>
        )}
      </div>
      {(error || state.error) && <p role="alert">{error || state.error}</p>}
      {!state.items && !state.error ? (
        <Skeleton label="Loading notifications" />
      ) : state.items?.length ? (
        <div className="notification-list">
          {state.items.map((item) => (
            <button
              key={item.id}
              className={"notification-item" + (!item.read_at ? " unread" : "")}
              onClick={() => void open(item)}
            >
              <span className="notification-dot" />
              <span>
                <b>{item.title}</b>
                <small>
                  {new Date(item.created_at).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </small>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="surface notification-empty">
          <Bell size={24} />
          <h2>All caught up</h2>
          <p>New messages will appear here.</p>
        </div>
      )}
    </section>
  );
}
