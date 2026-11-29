import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (request) => {
  if (request.headers.get('x-kesar-cron-secret') !== Deno.env.get('KESAR_CRON_SECRET')) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await client.from('events').select('id,title').eq('status', 'completed').lt('ends_at', sevenDaysAgo)
  // Delivery is intentionally delegated to a configured provider; this function only returns eligible events.
  return Response.json(error ? { error: error.message } : { eligibleEvents: data?.map((event) => ({ id: event.id, title: event.title })) ?? [] })
})
