export type MockProfile = { id: string; displayName: string; city: string; pronouns: string; socialBattery: number; isHost?: boolean }
export type MockEvent = { id: string; podId: string; title: string; venue: string; startsAt: string; status: 'published' | 'live' | 'completed'; category: string; description: string; sprite: number; price: number; duration: string }
export type MockDb = {
  profiles: MockProfile[]
  pods: { id: string; title: string; rationale: string; memberIds: string[]; status: 'forming' | 'confirmed' | 'completed' }[]
  events: MockEvent[]
  attendance: { eventId: string; profileId: string; status: 'invited' | 'confirmed' | 'checked_in' | 'declined' }[]
  messages: { id: string; eventId: string; senderId: string; body: string; createdAt: string }[]
  likes: { eventId: string; profileId: string }[]
  comments: { id: string; eventId: string; profileId: string; body: string; createdAt: string }[]
  asks: { id: string; eventId: string; profileId: string; body: string; createdAt: string }[]
  vibeChecks: { eventId: string; profileId: string; comfort: number; energy: number; included: number }[]
  pulses: { eventId: string; profileId: string; feltSafe: number; feltIncluded: number; wouldSeeAgain: string[] }[]
  safetyReports: { id: string; eventId: string; reporterId: string; status: 'open' | 'resolved' }[]
}

const KEY = 'kesar.mock-db.v2'
const now = '2026-11-28T10:30:00.000Z'

export const mockSeed: MockDb = {
  profiles: [
    { id: 'demo-ananya', displayName: 'Ananya', city: 'Pune, Maharashtra', pronouns: 'she/her', socialBattery: 2 },
    { id: 'demo-maya', displayName: 'Maya', city: 'Pune, Maharashtra', pronouns: 'she/her', socialBattery: 3, isHost: true },
    { id: 'demo-arjun', displayName: 'Arjun', city: 'Pune, Maharashtra', pronouns: 'he/him', socialBattery: 3 },
    { id: 'demo-tara', displayName: 'Tara', city: 'Pune, Maharashtra', pronouns: 'she/they', socialBattery: 2 },
  ],
  pods: [{ id: 'demo-clay-pod', title: 'Clay & conversations', rationale: 'Shared creative intent, a quiet pace, and complementary energy.', memberIds: ['demo-ananya', 'demo-maya', 'demo-arjun', 'demo-tara'], status: 'confirmed' }],
  events: [
    { id: 'demo-clay-event', podId: 'demo-clay-pod', title: 'Clay & conversations', venue: 'Kala Studio · Koregaon Park', startsAt: '2026-11-29T10:30:00.000Z', status: 'published', category: 'Make something', description: 'A relaxed clay session for people who like making with their hands and meeting without the interview energy.', sprite: 4, price: 399, duration: '90 min' },
    { id: 'demo-sketch-event', podId: 'demo-clay-pod', title: 'Sunday sketch walk', venue: 'Aga Khan Palace gardens', startsAt: '2026-11-30T08:30:00.000Z', status: 'published', category: 'Move gently', description: 'Bring a pen or borrow one. A low-pressure stroll, tiny sketches, and room for good questions.', sprite: 7, price: 0, duration: '75 min' },
    { id: 'demo-coffee-event', podId: 'demo-clay-pod', title: 'Coffee & cowork', venue: 'Brew House · Viman Nagar', startsAt: '2026-12-01T05:30:00.000Z', status: 'published', category: 'Quiet company', description: 'Settle into a shared table with other thoughtful people. Work, chat, or just drink something warm.', sprite: 5, price: 199, duration: '2 hours' },
  ],
  attendance: [
    { eventId: 'demo-clay-event', profileId: 'demo-ananya', status: 'invited' },
    { eventId: 'demo-clay-event', profileId: 'demo-maya', status: 'confirmed' },
    { eventId: 'demo-clay-event', profileId: 'demo-arjun', status: 'confirmed' },
    { eventId: 'demo-clay-event', profileId: 'demo-tara', status: 'confirmed' },
  ],
  messages: [
    { id: 'message-1', eventId: 'demo-clay-event', senderId: 'demo-maya', body: 'Hey everyone! No pottery experience needed. See you at 4.', createdAt: now },
    { id: 'message-2', eventId: 'demo-clay-event', senderId: 'demo-tara', body: 'Excited to meet you all!', createdAt: now },
  ],
  likes: [{ eventId: 'demo-clay-event', profileId: 'demo-maya' }, { eventId: 'demo-clay-event', profileId: 'demo-tara' }, { eventId: 'demo-sketch-event', profileId: 'demo-arjun' }],
  comments: [{ id: 'comment-1', eventId: 'demo-clay-event', profileId: 'demo-maya', body: 'No pottery experience needed. Promise.', createdAt: now }],
  asks: [],
  vibeChecks: [
    { eventId: 'demo-clay-event', profileId: 'demo-maya', comfort: 5, energy: 3, included: 5 },
    { eventId: 'demo-clay-event', profileId: 'demo-arjun', comfort: 4, energy: 3, included: 4 },
    { eventId: 'demo-clay-event', profileId: 'demo-tara', comfort: 4, energy: 2, included: 4 },
  ],
  pulses: [],
  safetyReports: [],
}

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export function getMockDb(): MockDb {
  if (typeof window === 'undefined') return copy(mockSeed)
  const stored = window.localStorage.getItem(KEY)
  if (!stored) { const seed = copy(mockSeed); window.localStorage.setItem(KEY, JSON.stringify(seed)); return seed }
  try { return JSON.parse(stored) as MockDb } catch { window.localStorage.removeItem(KEY); return getMockDb() }
}

export function saveMockDb(db: MockDb) {
  if (typeof window !== 'undefined') window.localStorage.setItem(KEY, JSON.stringify(db))
}

export function resetMockDb() { saveMockDb(copy(mockSeed)) }

export function addMockMessage(body: string) {
  const db = getMockDb()
  db.messages.push({ id: crypto.randomUUID(), eventId: 'demo-clay-event', senderId: 'demo-ananya', body, createdAt: new Date().toISOString() })
  saveMockDb(db)
}

export function submitMockVibeCheck(comfort: number, energy: number, included: number) {
  const db = getMockDb()
  db.vibeChecks = db.vibeChecks.filter((response) => response.profileId !== 'demo-ananya')
  db.vibeChecks.push({ eventId: 'demo-clay-event', profileId: 'demo-ananya', comfort, energy, included })
  saveMockDb(db)
}

export function updateMockRsvp(status: 'confirmed' | 'checked_in' | 'declined', eventId = 'demo-clay-event') {
  const db = getMockDb()
  const rsvp = db.attendance.find((item) => item.eventId === eventId && item.profileId === 'demo-ananya')
  if (rsvp) rsvp.status = status
  else db.attendance.push({ eventId, profileId: 'demo-ananya', status })
  saveMockDb(db)
}

export function toggleMockLike(eventId: string) {
  const db = getMockDb(); const index = db.likes.findIndex((like) => like.eventId === eventId && like.profileId === 'demo-ananya')
  if (index >= 0) db.likes.splice(index, 1); else db.likes.push({ eventId, profileId: 'demo-ananya' })
  saveMockDb(db)
}

export function addMockComment(eventId: string, body: string) {
  const db = getMockDb(); db.comments.push({ id: crypto.randomUUID(), eventId, profileId: 'demo-ananya', body, createdAt: new Date().toISOString() }); saveMockDb(db)
}

export function addMockAsk(eventId: string, body: string) {
  const db = getMockDb(); db.asks.push({ id: crypto.randomUUID(), eventId, profileId: 'demo-ananya', body, createdAt: new Date().toISOString() }); saveMockDb(db)
}

export function addMockSafetyReport() {
  const db = getMockDb()
  db.safetyReports.push({ id: crypto.randomUUID(), eventId: 'demo-clay-event', reporterId: 'demo-ananya', status: 'open' })
  saveMockDb(db)
}

export function addMockPulse(wouldSeeAgain: string[]) {
  const db = getMockDb()
  db.pulses = db.pulses.filter((pulse) => pulse.profileId !== 'demo-ananya')
  db.pulses.push({ eventId: 'demo-clay-event', profileId: 'demo-ananya', feltSafe: 5, feltIncluded: 4, wouldSeeAgain })
  saveMockDb(db)
}
