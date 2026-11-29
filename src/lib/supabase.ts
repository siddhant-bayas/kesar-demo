import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Demo mode deliberately works without credentials. Add these two Vite variables
// to connect the Android/web client to a real Supabase project.
export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { flowType: "pkce" },
      })
    : null;
