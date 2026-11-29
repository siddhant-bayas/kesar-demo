import { setImageAccount } from "./image-cache";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
export const nativeCallback = "com.kesar.app://auth/callback";
export function authRedirect() {
  return Capacitor.isNativePlatform()
    ? nativeCallback
    : location.origin + location.pathname;
}

export async function signInMethods(signal: AbortSignal) {
  const settings = await fetch(
    import.meta.env.VITE_SUPABASE_URL + "/auth/v1/settings",
    {
      signal,
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    },
  );
  if (!settings.ok) throw new Error("Could not load sign-in methods.");
  const { external } = await settings.json();
  return { google: external?.google === true, phone: external?.phone === true };
}

export async function googleSignIn() {
  if (!supabase) throw new Error("Sign-in is unavailable.");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: authRedirect(), skipBrowserRedirect: true },
  });
  if (error) throw error;
  window.location.assign(data.url);
}

export function useAccount() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [recovering, setRecovering] = useState(false);
  const [callbackError, setCallbackError] = useState("");
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setImageAccount(next?.user.id ?? null);
      setSession(next);
      setReady(true);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !supabase) return;
    let active = true;
    let used = "";
    async function callback(raw: string) {
      const url = new URL(raw);
      if (
        url.protocol !== "com.kesar.app:" ||
        url.hostname !== "auth" ||
        url.pathname !== "/callback"
      )
        return;
      const code = url.searchParams.get("code");
      if (!active || !code || used === code) {
        if (active && url.searchParams.get("error"))
          setCallbackError(
            url.searchParams.get("error_description") ??
              "Sign-in was cancelled.",
          );
        return;
      }
      used = code;
      const flowId = url.searchParams.get("sb_flow_id");
      const { error } = await supabase!.auth.exchangeCodeForSession(
        code,
        flowId ? { flowId } : undefined,
      );
      if (!active) return;
      if (error) setCallbackError(error.message);
    }
    const listener = App.addListener(
      "appUrlOpen",
      ({ url }) => void callback(url),
    );
    void App.getLaunchUrl().then((result) => {
      if (result?.url) void callback(result.url);
    });
    return () => {
      active = false;
      void listener.then((handle) => handle.remove());
    };
  }, []);
  return {
    session,
    ready,
    recovering,
    callbackError,
    finishRecovery: () => setRecovering(false),
  };
}
export type Account = ReturnType<typeof useAccount>;
