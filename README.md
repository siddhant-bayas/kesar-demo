# Kesar

Kesar lets ages 13–17 explore curated sample activities and helps adults find small-group activities in Pune and stay in touch after an event. The React app opens at sign-in for new visitors, then opens Events for signed-in adults. It runs on the web and in a Capacitor Android wrapper.

## Run

```bash
npm install
npm run dev
```

## Demo journey

The hosted build is available at [Kesar on GitHub Pages](https://siddhant-bayas.github.io/kesar-events-demo/).

Sign in and complete the three onboarding steps to browse Events and People. Kesar ranks event picks using interest tags, saved events, and check-ins. People uses opt-in profiles, searchable usernames, and shared interests. A mutual prompt like unlocks a private conversation.

1. Open **Ask Kesar** from Events or Messages. Try “free campus events,” ask what to bring, then draft an invite. The on-device naïve Bayes classifier helps rank real entries in the event catalog and explains the match.
2. Open an event to see its venue, group size and accessibility notes. Sign in, reserve, choose what kind of connection you are open to, then use **Sample event check-in**. The group chat is available after reservation.
3. Open **My events → Upcoming** to find the event pass, directions and group chat. After check-in, open the gallery or save a private reflection. A live event accepts reflections from its start through the following 24 hours. A sample event also accepts them early after sample check-in.
4. Have a second signed-in attendee reserve and check in to the same event. Choose the same connection type on both accounts to unlock a private chat.
5. Use **Campus** or the **Study groups** filter to find sample student activities. **Near me** shows mapped venues in distance order, with an area picker when location is unavailable.
6. **Feed** shows member stories and live community posts, with photo uploads, optional event links, likes, and a threaded comments drawer. Event details link to discussions with upvotes and sorting. Stories support photos, expire after 24 hours, and follow the author’s profile visibility. Member profiles show recent posts and active stories. **Messages** combines event and People conversations. **Settings → Fictional demo** opens the separately routed, local-only sample profiles and conversations.

## Android

```bash
npm run build
npx cap sync android
cd android
./gradlew :app:assembleDebug
```

Use JDK 21 and Android SDK platform 36. The installable debug APK appears in `android/app/build/outputs/apk/debug/app-debug.apk`.

## Age access

A private, self-reported date of birth determines access for new accounts. Ages 13–17 can browse curated sample activities. Live community activity, hosting, messages, matching, and reservations require adult access. Earlier profiles were created in the adult experience and retain access.

## Supabase

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` to the project URL and publishable key. The live event catalog, reservation, check-in, connections and event chats use Supabase Auth and Postgres. The event schema is in [202611280002_event_first.sql](./supabase/migrations/202611280002_event_first.sql). The fictional social demo stores its own data on-device. Apply the [campus, chat, and profile migration](./supabase/migrations/20261129033554_campus_chat_profiles.sql), the [community feed migration](./supabase/migrations/20261129034659_community_feed.sql), the [member stories migration](./supabase/migrations/20261129040131_member_stories.sql), the [photo posts and event threads migration](./supabase/migrations/20261129042723_photo_posts_event_threads.sql), the [thread reply access migration](./supabase/migrations/20261129043311_validate_thread_reply_visibility.sql), and the [age access and media migration](./supabase/migrations/20261129050725_story_media_event_posters_age_groups.sql) before running this build against an existing project. The [event reflections migration](./supabase/migrations/20261129052337_event_wrap_up.sql) and [check-in window migration](./supabase/migrations/20261129102822_event_checkin_window.sql) complete the event-day flow.

Never put a Supabase service-role key, an LLM API key, or the cron secret in the client environment.

## Hosting and account setup

Host tools show the guest list, check-in totals and an activity-specific facilitation guide. The host can open check-in from two hours before the event until 24 hours after its start. After the reflection window closes, the host sees a group summary only if at least three guests responded. My Events shows upcoming, past and hosted events. Postgres ranks event search across titles, venues and descriptions. Ask Kesar combines the activity classifier, interest tags, and constraints from a conversation. It uses listing details for preparation and offers optional icebreakers and invitation drafts. Hosts can publish social events, campus events, and free study groups, choose a bundled or uploaded poster, and add a venue pin.

The private Supabase Storage buckets accept images up to 10 MB, with PDF also allowed for chat attachments. Gallery access requires check-in. Direct message attachments use the same membership and consent rules as their message. Photos render inline in chat. Settings can delete the People profile and remove its photos, likes, and People chats while preserving the sign-in and event history.

Configure Supabase Auth email delivery and allowlist the hosted URL, development URL, and Android callback `com.kesar.app://auth/callback`. The app uses PKCE. Open emailed confirmations and reset links on the device and in the browser or app that initiated the request. A different email callback can be set with `VITE_AUTH_REDIRECT_URL`.

On the hosted project, set **Authentication → URL Configuration → Site URL** to `https://siddhant-bayas.github.io/kesar-events-demo/` and add this exact URL to **Redirect URLs**. Use a newly requested confirmation email after changing it. The local `supabase/config.toml` does not update hosted Auth settings on its own.

The welcome screen shows email immediately and adds Google or phone when Supabase reports the provider is enabled. To enable Google, configure an OAuth client in Google Cloud with the Supabase project callback `https://rffuhaclmrxhqhxlxkwe.supabase.co/auth/v1/callback`, then put the client ID and secret in the Google provider settings in Supabase. To enable phone login, configure Supabase Phone Auth with an SMS provider. Provider secrets do not belong in app environment files or GitHub.

Hosts can offer an INR ticket with a UPI address. The payment screen opens a UPI app and collects a transaction reference. The host must verify the transfer in their own bank or UPI app before approving it. Guests can reopen their receipt in **My events → Payments**, correct a rejected reference before the event starts, and open the pass after the host confirms payment. Automated settlement, refunds and gateway webhooks require a payment provider account.

## iPhone Home Screen

Open the hosted build in Safari. Choose **Share** and **Add to Home Screen**. If offered, enable **Open as Web App**. The home-screen version uses the same Supabase account and requires internet access.

## Rollback checkpoint

The source repository and the GitHub Pages build repository both have a `pre-account-discovery` tag. To inspect or rebuild the prior source in a new branch, run `git switch -c rollback/account-discovery pre-account-discovery`. The discovery migrations are additive. The previous build can run with the current database, so a code rollback can preserve newer profile and discovery records.

## Model-powered Ask Kesar

The `ask-kesar` Edge Function uses the signed-in member's visible upcoming event catalog, interests and saved events to answer questions and link to real listings. Set the server-side Edge Function secrets `KESAR_AI_PROVIDER` to `nvidia`, `gemini`, `openai` or `groq`, and `KESAR_AI_API_KEY` to that provider's key. NVIDIA is the default provider and uses the free hosted `nvidia/nemotron-3.5-lightning-30b-a3b` endpoint. Generate a key at build.nvidia.com and set it only as a Supabase Edge Function secret. Optionally set `KESAR_AI_MODEL` to a compatible model. Requests are limited to 30 per adult account per hour. Messages and this event context are sent to the selected provider. If the provider is unavailable, the app identifies its on-device planner as the fallback.

## AI in conversations

Mention `@kesar` in an event discussion, event chat, or mutual People chat to ask a question. Kesar responds beneath the mention for everyone who can read it. The mentioned text, the linked post text for comments, and relevant event catalog data are sent to the configured AI provider. Shared answers do not use the sender's saved events or interests. If an answer fails, the sender can retry it. Ask Kesar supports a fresh chat from its header.

The web app caches its shell after an online visit so it can display the offline screen if connectivity is lost. Android includes the screen in the installed build.

## Message notifications

The Notifications screen lists incoming People and event-chat messages. On supported browsers, enable push from that screen to receive message alerts while the web app is closed. Push signing keys and the dispatch secret are held in Supabase Vault. The notification webhook and Edge Function send only a short message title and route, and expired browser subscriptions are removed. The Android build shows the same in-app inbox. Android uses a built-in Kotlin foreground service that checks Supabase for new notifications every 30 seconds to five minutes over HTTPS, with idle/error backoff and jitter. It displays an ongoing Android notification while listening. Android 15 limits data-sync foreground services to six hours in a 24-hour period. Reopening Kesar restarts listening when Android allows it. In-app notifications remain available. No separate distributor app or Firebase is required.

## Calendar, reports, invitations and policies

Calendar is a separate navigation tab. Event filters collapse into one panel and chat listings put the event name before the conversation name. Reports open in an accessible native dialog. Shared message bodies and AI answers render Markdown with HTML and embedded images disabled; uploaded chat images retain the attachment renderer.

Apply `20261130000637_event_invitations.sql` and redeploy `ask-kesar` and `kesar-mention`. The AI can call `prepare_event_invitation` to expand explicitly mentioned usernames or a named joined event group. In a group mention, “this group” refers to the verified source group. The server resolves eligible recipients and the UI previews the names; the member must press Send. Sending rechecks eligibility. Invitations never reserve or pay for anyone. Only mutual People connections or people in shared joined events are eligible; blocks, existing invitations and known attendance are excluded. A preview is capped at 50 recipients. Recipient notifications use the existing browser and native notification delivery. Messages links to the invitations inbox.

Public `#legal/privacy`, `#legal/terms`, `#legal/community` and `#legal/refunds` pages identify Mandrin and `mail.mandrin@gmail.com`. Email signup records the policy version after an explicit acknowledgement. These pages describe current behavior, not a certification of legal compliance. Before public launch, the operator still needs legal review, a named grievance officer and complaint-handling process, a documented retention/deletion process, provider processing arrangements, event-host refund policies, and a review of minor access and consent requirements. People-profile deletion remains distinct from complete Auth-account erasure.

Validation for this update covered mobile/web calendar navigation, modal Escape/focus behavior, Markdown rendering, Enter/Shift+Enter and disabled AI send while waiting. Live Supabase tests covered individual and group AI tool previews, recipient notification, decline-only updates, rejected unjoined source groups and no automatic sends. Temporary QA messages and invitations were removed afterward. Supabase’s security advisor reports existing warnings about signed-in callable privileged helper functions and disabled leaked-password protection; this update adds no privileged public functions.

## Messages and device caching

Messages is a unified DM inbox with server-side search, All/Unread/Events/People filters, avatars, recent-message previews, timestamps and cursor pagination. Event titles remain primary. Invitations use the envelope icon in the inbox header. My Events no longer duplicates the Calendar tab. Event filters use SVG icons and suppress the browser disclosure marker.

Apply `20261130003050_scalable_inbox_and_live_updates.sql` for the inbox RPC, read-path indexes and private live signals. See [capacity assumptions and verification](docs/SCALING.md) for the 15,000-member target, cache safeguards, actual checks and remaining hosting/load-test requirements. Device caching and image optimization use browser APIs and add no runtime dependency.

Push registration uses the security-invoker `kesar_register_push` RPC from `20261130004907_idempotent_push_registration.sql`. Concurrent startup/resume/settings calls atomically refresh the same endpoint's keys. The account ID must match the signed-in member, and RLS prevents updating another member's subscription. Browser settings can repair an existing browser subscription whose database registration is missing; a subscription retained from a different account is rotated rather than transferred. Regression checks: `node tests/push-registration.cjs` and `PLAYWRIGHT_MODULE=/path/to/playwright node tests/push-browser.cjs` with the dev server on port 4181.
