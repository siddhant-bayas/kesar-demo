-- Demo-only fictional data. Create matching auth users in the Supabase dashboard or use this after local `supabase start`.
-- The mobile app automatically uses its in-memory demo when no authenticated user is present.
insert into public.pods (id,title,rationale,status,intent,city) values ('11111111-1111-1111-1111-111111111111','Clay & conversations','Shared creative intent, a quiet pace, and complementary energy.','confirmed','long_term','Pune') on conflict do nothing;
