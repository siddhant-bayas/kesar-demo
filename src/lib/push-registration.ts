import { supabase } from "./supabase";
export type PushCredentials = {
  endpoint: string;
  p256dh: string;
  auth: string;
};
export async function registerPush(
  user: string,
  registration: PushCredentials,
) {
  const { error } = await supabase!.rpc("kesar_register_push", {
    expected_user: user,
    endpoint_key: registration.endpoint,
    public_key: registration.p256dh,
    auth_secret: registration.auth,
  });
  if (error) throw error;
}
export function browserCredentials(
  subscription: PushSubscription,
): PushCredentials {
  const details = subscription.toJSON();
  if (!details.keys?.p256dh || !details.keys.auth)
    throw new Error("Could not read this browser’s notification registration.");
  return {
    endpoint: subscription.endpoint,
    p256dh: details.keys.p256dh,
    auth: details.keys.auth,
  };
}
