# Kesar architecture

## Purpose and boundaries

Kesar is a React/Vite application for discovering small-group activities in Pune, reserving and attending events, making consent-based connections, and sharing community updates. It runs as a web/PWA and inside a Capacitor Android shell.

The product has two deliberately separate experiences:

- **Live Kesar** is the normal authenticated application. It uses Supabase Auth, Postgres, Storage, RPCs, Realtime-style polling, Edge Functions, browser push, and Android UnifiedPush.
- **Fictional demo** (`#/demo/...`) is a local-only sample social community. Its profiles, posts, stories, likes, friendships, messages, reports, and legacy event journey live in `localStorage`; it must not be treated as live user data.

## Runtime topology

```text
Browser / Capacitor Android app
  main.tsx
    └─ Connectivity (online/offline boundary)
        └─ SocialApp (hash router, access gates, application shell)
             ├─ Live Kesar screens ─── Supabase JS client ─── Supabase
             │                                            ├─ Auth
             │                                            ├─ Postgres + RLS + RPCs
             │                                            ├─ Storage buckets
             │                                            └─ Edge Functions
             └─ Fictional demo screens ─────────────────── localStorage

Supabase database triggers ──> notifications ──> send-web-push Edge Function
Android native bridge ────────> UnifiedPush / ntfy subscription handling
```

## Client architecture

### Boot and platform layers

| Area | Primary files | Responsibility |
| --- | --- | --- |
| Entry point | `src/main.tsx` | Mounts React in `StrictMode`, wraps it in `Connectivity`, and registers the production service worker. |
| Application/router | `src/SocialApp.tsx` | Hash-route parsing, navigation, modal routes, authorization redirects, responsive shell, live/demo separation, and access-gate orchestration. |
| Connectivity | `src/Connectivity.tsx`, `src/offline.css` | Replaces the app with an offline recovery screen when the browser reports no network. |
| Web installability | `public/kesar.webmanifest`, `public/service-worker.js` | Web-app manifest and shell caching for an already-visited application. |
| Android wrapper | `android/`, `capacitor.config.ts` | Capacitor WebView host, deep-link auth callback, notification icon/service/plugin, and Android packaging. |

The main router uses `location.hash`, rather than a server router. A route has the shape `#/<page>/<id>/<screen>/<peer>`. `SocialApp` owns the current path, retains a previous route for back navigation, and renders full-width chat separately from the normal sidebar/mobile navigation shell.

### Identity and access gates

1. `useAccount` (`src/lib/account.ts`) subscribes to Supabase Auth and handles PKCE deep links in the native app.
2. `SocialApp` loads the member's People profile and `kesar_age_access` record.
3. No session opens sign-in/recovery screens; no age record opens the date-of-birth gate; an adult with no People profile completes onboarding.
4. A 13–17 account is diverted to the restricted `TeenExplore` experience. Adults receive the live application.

This makes age gating a routing concern and a database-enforced rule: the database separately restricts youth accounts to curated sample event reads and rejects adult-only writes.

### Feature modules

| Module | Files | Responsibility |
| --- | --- | --- |
| Events | `Events.tsx`, `EventImage.tsx`, `NearbyEvents.tsx`, `EventMap.tsx` | Catalogue, search/filtering, recommendations, event detail, event chat and private connection choices. |
| Event lifecycle | `EventTools.tsx`, `EventDay.tsx` | Creation/publishing, reservations and payments, host operations, passes, check-in, gallery, reflections, recap, attachments, and event inbox. |
| People | `ProfileOnboarding.tsx`, `People.tsx`, `MemberProfile.tsx`, `lib/discovery.ts` | Adult profile creation, discovery, likes/matches, People messages, visibility, and interest-based ranking. |
| Community | `Feed.tsx`, `MemberStories.tsx`, `Publish.tsx` | Posts, photo uploads, likes, replies/threading, event discussions, 24-hour stories, and member profiles. |
| Messaging | `Chat.tsx`, `EventTools.tsx`, `People.tsx`, `lib/chat-back.ts` | Shared chat layout/log, event group/private chats, consent-based People chat, composing and file attachments. |
| AI | `AskKesar.tsx`, `KesarReply.tsx`, `lib/ask-kesar.ts`, `lib/mention.ts` | Personal event-planning conversation, event picks, on-device fallback planner, and shared `@kesar` replies. |
| Account/safety | `Account.tsx`, `AgeAccess.tsx` | Authentication, recovery, account/profile settings, privacy controls, deletion, and age access. |
| Notifications | `Notifications.tsx`, `lib/notifications.ts`, `lib/push.ts`, `lib/native-push.ts` | In-app inbox, push registration, service-worker notifications, and Android UnifiedPush controls. |
| Demo | `App.tsx`, `Publish.tsx`, `lib/social.ts`, `lib/mock-db.ts` | Earlier/local fictional social and pod journey, retained behind the `demo` namespace. |

Shared visual primitives are intentionally lightweight and local: `Mascot`, `Dropdown`, image/profile components, CSS files per feature, Lucide icons, and Base UI/Vaul for the comments drawer.

## Data and service architecture

### Client data access

`src/lib/supabase.ts` creates a Supabase client only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are present. A missing configuration permits the local fictional demo but cannot load live data. No service-role or AI secret belongs in the client.

The live client reads tables directly when RLS permits it, invokes Postgres RPCs for multi-row/privileged business operations, uploads permitted media to Storage, and invokes Edge Functions for model-backed work. Several event/chat views use periodic refresh while visible rather than a client-side realtime subscription.

### Domain data

| Domain | Main tables / facilities | Notes |
| --- | --- | --- |
| Identity and legacy pod flow | `profiles`, `onboarding_profiles`, `pods`, `pod_members`, `events`, `event_attendance`, `group_messages` | Original pod/event schema; supports the legacy demo-oriented flow and related server functions. |
| Live events | `kesar_events`, `kesar_attendees`, `kesar_event_saves`, `kesar_invites`, `kesar_messages`, `kesar_blocks` | Public catalogue with adult-only participation; reservation, check-in, group/private event messaging, mutual connection options, search, and blocking. |
| Payments and event media | `kesar_payment_refs`, `kesar_gallery`, Storage | Manual UPI reference workflow; host verifies references. Gallery requires check-in. |
| Event wrap-up | `kesar_event_reflections`, host recap RPCs | Private attendee reflections and aggregate-only host recap after enough responses. |
| People | `kesar_people`, `kesar_people_likes`, `kesar_people_messages` | Discoverable adult profiles, mutual-match guard, direct messages, and profile image access. |
| Community | `kesar_feed_posts`, `kesar_feed_likes`, `kesar_feed_replies`, `kesar_member_stories` | Adult community posts, threaded replies, optional event links/photos, and expiring stories. |
| Access, AI and notifications | `kesar_age_access`, `kesar_ai_replies`, private `ai_usage`, `kesar_notifications`, `kesar_web_push` | Date-of-birth access control, AI quota/shared answers, notification inbox, and device subscriptions. |

The ordered migrations in `supabase/migrations/` are the source of truth for schema evolution. They enable RLS on user-facing tables and use policies, functions, triggers, constraints, and scoped Storage policies to protect visibility, consent, ownership, age access, and media access.

### Server-side functions

| Function | Invocation | Purpose |
| --- | --- | --- |
| `ask-kesar` | Authenticated live client | Enforces adult access and hourly quota, retrieves permitted event/profile context, calls the configured model provider, validates the JSON result, and returns up to three real event picks. |
| `kesar-mention` | After a sender posts `@kesar` | Validates that the caller authored a visible source message/reply, obtains a shared-context answer through `ask-kesar`, then persists the shared reply. |
| `send-web-push` | Notification dispatch trigger/webhook | Validates a Vault-backed dispatch secret, sends short route-aware web pushes, and removes expired subscriptions. |
| `pod-assemble` | Authenticated legacy flow | Lists eligible forming pods without attractiveness ranking. |
| `profile-extract` | Authenticated legacy flow | Scrubs direct contact details and stores a conservative onboarding summary. |
| `outcome-followup` | Cron-secret protected | Returns eligible completed legacy events for a separately configured follow-up delivery process. |

## Screen-wise division

### Entry, account, and age screens

| Route / condition | Screen | Component | Main responsibility |
| --- | --- | --- | --- |
| `#/account`, `#/account/<mode>` | Sign in, sign up, recovery | `AccountScreen`, `PhoneScreen` | Email/password auth, configured Google/phone options, password recovery, and return to the saved destination. |
| Authenticated, no age record | Age gate | `AgeGate` | Collect private date of birth once; routes teens to the restricted experience. |
| Adult, no People profile | Profile onboarding | `ProfileOnboarding` | Three steps: identity, interests, and pace/intent/discoverability/photo. |
| `#/settings` | Settings | `Settings` | Account settings, profile editing, demo access, sign-out, and navigation to privacy/deletion. |
| `#/privacy` | Privacy and safety | `Settings` | Privacy/account safety controls. |
| `#/editprofile` | Edit profile | `ProfileOnboarding` | Updates the adult People profile and photo. |
| `#/deleteprofile` | Delete People profile | `DeleteProfile` | Removes discovery-facing profile data without deleting account/event history. |
| Offline condition | Offline recovery | `Connectivity` | Explains loss of connection and allows a retry. |

### Youth experience

| Route | Screen | Component | Main responsibility |
| --- | --- | --- | --- |
| `#/events` (teen) | Explore activities | `TeenExplore` | Lists only curator-marked sample study, campus, and creative activities. |
| `#/events/<eventId>` (teen) | Sample activity detail | `TeenExplore` | Shows description, access notes, schedule, and venue; has no live social/reservation actions. |

### Events and attendance

| Route | Screen | Component | Main responsibility |
| --- | --- | --- | --- |
| `#/events` | Event catalogue | `Events` | Browse upcoming listings; filter by type, topic, date, price, tags, and saved status; invoke full-text event/venue search; show ranked recommendation. |
| `#/campus`, `#/study` | Scoped catalogue | `Events` | Starts catalogue with campus or study-group kind selected. |
| `#/nearby` | Nearby events | `NearbyEvents`, `EventMap` | Uses available location/area selection, distances, directions, and a map. |
| `#/events/<eventId>` | Event detail | `EventDetail` | Displays listing and access details; saves events; supports reservation and connection intent, check-in status, guests, share link, discussions, and connection choices. |
| `#/events/<eventId>/checkout` | UPI checkout | `Checkout` | Opens UPI payment, captures a 12-digit transaction reference, and displays host-verification state. |
| `#/events/<eventId>/pass` | Event pass | `EventPass` | Shows reservation/pass details and directions. |
| `#/events/<eventId>/chat` | Event group chat | `EventDetail`, `ChatWindow` | Group messages and permitted image/PDF attachments after reservation. |
| `#/events/<eventId>/chat/<peerId>` | Private event connection chat | `EventDetail`, `ChatWindow` | Private conversation only after matched event intent/consent. |
| `#/events/<eventId>/discussion` | Event discussion | `Feed` | Filters community posts to the event. |
| `#/events/<eventId>/discussion/new` | New event discussion | `WritePost` | Writes a post linked to the event. |
| `#/events/<eventId>/gallery` | Event gallery | `Gallery` | Checked-in attendees view, upload, and remove their own shared photos. |
| `#/events/<eventId>/reflection` | Private reflection | `Reflection` | Captures post-event ratings and reflection during the permitted window. |
| `#/events/<eventId>/host` | Host tools | `HostEvent`, `HostGuide` | Host-only roster, check-in opening, facilitation guide, and payment-reference review. |
| `#/events/<eventId>/block/<peerId>` | Block attendee | `BlockAttendee` | Blocks an event connection/peer. |
| `#/createevent` | Create event | `CreateEvent` | Adult host publishes social/campus/study listings, poster/venue pin, capacity, timing, access notes, and optional UPI details. |
| `#/history`, `#/history/payments` | My events | `MyEvents`, `MyPayments` | Upcoming, past, hosting, and payment views; links to passes or host tools. |

### Community, people, and messaging

| Route | Screen | Component | Main responsibility |
| --- | --- | --- | --- |
| `#/feed` | Community feed | `Feed` | Displays community posts and stories; supports feed filtering and post navigation. |
| `#/feed/new` | Write post | `WritePost` | Publishes a post with optional photo and optional event link. |
| `#/feed/<postId>` | Feed post | `Feed` | Opens the selected post/thread context. |
| `#/story/new` | New story | `WriteStory` | Publishes a photo/text story that expires after 24 hours. |
| `#/story/<storyId>` | Story viewer | `StoryViewer` | Shows active visible stories and tracks viewing. |
| `#/people` | People discovery | `People` | Searches and browses opted-in adult profiles, ranks shared interests, sends/withdraws likes, and exposes matches. |
| `#/people/<username>` | Member profile | `People` / `MemberProfilePage` | Views a member profile, visibility-allowed stories/posts, shared interests, and match actions. |
| `#/people/<username>/chat` | People chat | `PeopleChat`, `ChatWindow` | Mutual-match direct messages with permitted attachments. |
| `#/you` | My member profile | `MemberProfilePage` | Displays the signed-in member's public-facing People profile, posts, and stories. |
| `#/inbox` | Messages hub | `EventInbox`, `PeopleInbox` | Combines event conversations, mutual People chats, and the Ask Kesar entry point. |
| `#/ask`, `#/ask/<eventId>` | Ask Kesar | `AskKesar` | Personal event-planning chat; optional focused-event context, model response/picks, and local fallback planner. |
| `#/notifications` | Notifications | `Notifications` | Marks incoming chat notices as read and configures browser/Android push. |

### Fictional demo routes

All demo routes start with `#/demo/`; the shell labels this data as fictional. They are useful for showcasing the interaction model without a Supabase account but are not part of the live data path.

| Route group | Screens | Primary responsibility |
| --- | --- | --- |
| `#/demo/feed`, `#/demo/feed/new`, `#/demo/screen/comment/...`, `#/demo/screen/moment/...` | Demo feed, creation, comments, moment overlay | Local posts, likes, saves, and comments. |
| `#/demo/profile/<personId>`, `#/demo/introductions`, `#/demo/friends`, `#/demo/saved` | Profiles and social graph | Sample profile browsing, likes, friend requests, and saved moments. |
| `#/demo/inbox`, `#/demo/dm/<personId>` | Demo inbox/chat | Local mutual-match conversations. |
| `#/demo/story/...`, `#/demo/screen/create`, `#/demo/screen/edit` | Stories and authoring overlays | Local 24-hour stories, image creation, and profile editing. |
| `#/demo/plans`, `#/demo/pod`, `#/demo/group`, `#/demo/host`, `#/demo/pulse`, `#/demo/match` | Legacy event/pod journey | Demonstrates a pod, group chat, host tools, private pulse, and mutual follow-up. |
| `#/demo/screen/accounts`, `#/demo/screen/support` | Demo utilities | Switches sample actor or stores a private local report. |

## Security and operational constraints

- Supabase RLS is the primary data boundary. UI checks improve navigation but are not the authorization source of truth.
- Access requires mutually visible/consented relationships: event messages require event membership; People messages require mutual matching; community content follows author visibility; gallery requires check-in.
- Adult-only operations are protected in the database using `kesar_is_adult` and write triggers, not only by hiding controls.
- Storage paths and policies scope uploads/read access to their domain (profile images, posts/stories, event gallery, and chat attachments); media size/type validation also occurs in the UI.
- UPI is a manual reference workflow. Kesar does not verify funds automatically; hosts must verify in their own bank/UPI app before confirmation.
- AI providers and dispatch secrets are server-side Edge Function configuration. `ask-kesar` validates input/output, limits request volume, and only returns events from the authorized catalog context.
- Web pushes contain a short title and route; notification subscriptions are removed after permanent push failures. Android uses UnifiedPush/ntfy rather than Firebase.

## Development and deployment

- Run the web app with `npm install` and `npm run dev`; `npm run build` runs TypeScript build checks and the Vite production build.
- Live mode requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Apply migrations in order to a Supabase project and configure Auth redirect URLs for web and `com.kesar.app://auth/callback`.
- Build Android with `npm run build`, `npx cap sync android`, then Gradle as documented in `README.md`.
- The deployment must configure Edge Function secrets (`KESAR_AI_*`, service-role/Vault/dispatch values, and cron secret where relevant) outside the Vite client environment.
