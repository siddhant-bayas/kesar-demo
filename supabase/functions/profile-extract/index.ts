import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type Input = { freeText: string }
const scrub = (value: string) => value.replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '[email removed]').replace(/\b\+?[0-9][0-9 ()-]{7,}[0-9]\b/g, '[phone removed]')

Deno.serve(async (request) => {
  const auth = request.headers.get('Authorization') ?? ''
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: { user } } = await client.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const { freeText } = await request.json() as Input
  if (!freeText || freeText.length > 1600) return Response.json({ error: 'Prompt must be 1–1600 characters' }, { status: 400 })

  // Keep model credentials server-side. Replace this conservative parser with a validated LLM call.
  const summary = scrub(freeText).slice(0, 500)
  const { error } = await client.from('onboarding_profiles').upsert({ profile_id: user.id, profile_summary: summary, updated_at: new Date().toISOString() })
  return Response.json(error ? { error: error.message } : { summary })
})
