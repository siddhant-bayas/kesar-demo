import { supabase } from './supabase'
import { getMockDb } from './mock-db'

export type DemoSession = {
  profile: { id: string; displayName: string; city: string }
  pod: { id: string; eventTitle: string; members: { name: string; note: string }[] }
}

function fallback(): DemoSession {
  const db = getMockDb(); const pod = db.pods[0]; const profile = db.profiles.find((item) => item.id === 'demo-ananya')!
  return { profile: { id: profile.id, displayName: profile.displayName, city: profile.city }, pod: { id: pod.id, eventTitle: pod.title, members: pod.memberIds.map((id) => ({ name: db.profiles.find((item) => item.id === id)?.displayName ?? 'Kesar member', note: id === 'demo-maya' ? 'Makes tiny ceramics' : id === 'demo-arjun' ? 'Brings the good questions' : id === 'demo-tara' ? 'Looking for a quiet spark' : 'Creative and low-key' })) } }
}

export async function getDemoSession(): Promise<DemoSession> {
  if (!supabase) return fallback()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fallback()

  const { data: profile } = await supabase.from('profiles').select('id, display_name, city').eq('id', user.id).maybeSingle()
  if (!profile) return fallback()
  const { data: membership } = await supabase
    .from('pod_members')
    .select('pod_id, pods!inner(title, pod_members(profiles(display_name)))')
    .eq('profile_id', user.id)
    .limit(1)
    .maybeSingle()
  if (!membership) return { ...fallback(), profile: { id: profile.id, displayName: profile.display_name, city: profile.city ?? fallback().profile.city } }
  const pod = membership.pods as unknown as { title: string; pod_members: { profiles: { display_name: string } | null }[] }
  return {
    profile: { id: profile.id, displayName: profile.display_name, city: profile.city ?? fallback().profile.city },
    pod: { id: membership.pod_id, eventTitle: pod.title, members: pod.pod_members.map(({ profiles }) => ({ name: profiles?.display_name ?? 'Kesar member', note: 'Pod member' })) },
  }
}
