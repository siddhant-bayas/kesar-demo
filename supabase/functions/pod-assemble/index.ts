import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (request) => {
  const auth = request.headers.get('Authorization') ?? ''
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: { user } } = await client.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  // The MVP deliberately avoids attractiveness ranking. A production implementation
  // clusters only eligible profiles after relationship-intent, boundary, block, and access constraints.
  const { data: profile } = await client.from('profiles').select('city').eq('id', user.id).single()
  const { data: pods, error } = await client.from('pods').select('id,title,rationale,status').eq('status', 'forming').eq('city', profile?.city ?? '').limit(3)
  return Response.json(error ? { error: error.message } : { pods })
})
