import { Capacitor } from "@capacitor/core";
import { supabase } from "./supabase";
import { disableNativePush, isAndroid } from "./native-push";

export const browserPushSupported = () =>
  !Capacitor.isNativePlatform() &&
  "Notification" in window &&
  "serviceWorker" in navigator &&
  "PushManager" in window;

export async function unregisterPush(user: string) {
  if (isAndroid()) {
    await disableNativePush(user);
    return;
  }
  if (!browserPushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await supabase!
    .from("kesar_web_push")
    .delete()
    .eq("user_id", user)
    .eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}
