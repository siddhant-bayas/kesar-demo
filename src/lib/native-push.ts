import { registerPush } from "./push-registration";
import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { supabase } from "./supabase";

type Registration = {
  status: "off" | "registering" | "ready" | "failed";
  endpoint?: string;
  p256dh?: string;
  auth?: string;
};
type NativePush = {
  enable(input: { user: string }): Promise<void>;
  disable(input: { user: string }): Promise<void>;
  status(input: { user: string }): Promise<Registration>;
  pendingRoute(): Promise<{ route?: string }>;
  addListener(
    event: "notificationTap",
    listener: (event: { route: string }) => void,
  ): Promise<PluginListenerHandle>;
};
export const nativePush = registerPlugin<NativePush>("KesarPush");
export const isAndroid = () => Capacitor.getPlatform() === "android";
const keyFor = (user: string) => "kesar.native-push." + user;

export async function syncNativePush(user: string) {
  if (!isAndroid()) return false;
  const registration = await nativePush.status({ user });
  if (registration.status === "failed")
    throw new Error("The notification connection could not start. Try again.");
  if (
    registration.status !== "ready" ||
    !registration.endpoint ||
    !registration.p256dh ||
    !registration.auth
  )
    return false;
  if (!/^kesar-native:\/\/kesar-[a-zA-Z0-9_-]{43}$/.test(registration.endpoint))
    throw new Error("The notification endpoint is unavailable.");
  const previous = localStorage.getItem(keyFor(user));
  if (previous && previous !== registration.endpoint) {
    const { error } = await supabase!
      .from("kesar_web_push")
      .delete()
      .eq("endpoint", previous)
      .eq("user_id", user);
    if (error) throw error;
  }
  await registerPush(user, {
    endpoint: registration.endpoint,
    p256dh: registration.p256dh,
    auth: registration.auth,
  });
  localStorage.setItem(keyFor(user), registration.endpoint);
  return true;
}
export async function enableNativePush(user: string) {
  await nativePush.enable({ user });
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await syncNativePush(user)) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("The notification connection is still starting. Try again.");
}
export async function disableNativePush(user: string) {
  const endpoint = localStorage.getItem(keyFor(user));
  try {
    if (endpoint) {
      const { error } = await supabase!
        .from("kesar_web_push")
        .delete()
        .eq("endpoint", endpoint)
        .eq("user_id", user);
      if (error) throw error;
    }
  } finally {
    await nativePush.disable({ user });
    localStorage.removeItem(keyFor(user));
  }
}
async function resumeNativePush(user: string) {
  const status = await nativePush.status({ user });
  if (status.status === "ready") {
    await nativePush.enable({ user });
    await syncNativePush(user);
  }
}
export async function watchNativePush(
  user: string,
  navigate: (route: string) => void,
) {
  if (!isAndroid()) return () => {};
  const valid = (route?: string) => {
    if (route && /^[a-z]+(?:\/[a-z0-9_-]+){0,4}$/.test(route)) navigate(route);
  };
  const onTap = await nativePush.addListener("notificationTap", (e) =>
    valid(e.route),
  );
  const onResume = await App.addListener("appStateChange", (state) => {
    if (state.isActive) void resumeNativePush(user).catch(() => {});
  });
  void resumeNativePush(user).catch(() => {});
  valid((await nativePush.pendingRoute()).route);
  return () => {
    void onTap.remove();
    void onResume.remove();
  };
}
