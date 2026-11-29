import { connectMemberLive, watchRefresh } from "./live";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export type Notice = {
  id: string;
  title: string;
  route: string;
  created_at: string;
  read_at: string | null;
};
export function useNotifications(user: string) {
  const [result, setResult] = useState<{
    user: string;
    items?: Notice[];
    error: string;
  }>();
  const refresh = useCallback(async () => {
    if (!user || !supabase) return;
    const { data, error } = await supabase
      .from("kesar_notifications")
      .select("id,title,route,created_at,read_at")
      .eq("recipient", user)
      .order("created_at", { ascending: false })
      .limit(100);
    setResult({ user, items: data ?? undefined, error: error?.message ?? "" });
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const disconnect = connectMemberLive(user);
    const stop = watchRefresh(refresh);
    return () => {
      stop();
      disconnect();
    };
  }, [user, refresh]);
  return {
    items: result?.user === user ? result.items : undefined,
    error: result?.user === user ? result.error : "",
    refresh,
  };
}
export type NotificationsState = ReturnType<typeof useNotifications>;
