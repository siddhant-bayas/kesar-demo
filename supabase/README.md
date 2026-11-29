# Supabase backend

1. Create a Supabase project, then run `supabase db push` from this directory (or paste the migration into the SQL editor).
2. Copy `.env.example` to `.env.local` and set the public URL and anon key for the React app.
3. Deploy Edge Functions with `supabase functions deploy profile-extract`, `pod-assemble`, and `outcome-followup`.
4. Keep `SUPABASE_SERVICE_ROLE_KEY`, LLM keys, and `KESAR_CRON_SECRET` only in Edge Function secrets—never in Capacitor or Vite variables.

The schema uses Row-Level Security throughout. In particular, raw vibe-check responses cannot be read by hosts. Hosts receive `host_vibe_summary(event_id)`, which returns nothing before three responses and only coarse bands afterwards.
