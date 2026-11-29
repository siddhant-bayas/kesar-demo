# Capacity target and validation

Target: approximately 15,000 registered users. This is not a claim of 15,000 simultaneous users or a load-test certification. No hosting plan or paid service was changed.

## Implemented

- One private, authenticated Broadcast channel per visible browser tab, scoped to `member:<auth.uid()>`. Database notifications send tiny invalidations rather than message bodies. Other members cannot join the channel. No table-wide Postgres Changes listeners.
- Live signals refresh relevant chat threads; a serialized 60–75 second fallback replaces three-second polling. Hidden tabs disconnect and stop reads. Reconnect and foreground resume refresh current data. Refresh bursts coalesce for 250 ms.
- Unified inbox uses a security-invoker RPC, latest-message previews, unread state, server search and filtering, and `(activity_at,thread_key)` cursor pagination. Clients request 31 rows, show 30, and the server caps any request at 51. Existing chat reads remain bounded to the latest 100 messages.
- Indexes cover event membership by member, event message thread/order, incoming People likes, People thread cursors, unread notification routes and invitation senders. Existing feed/comments already use bounded pages. The inbox does not download all likes and profiles into the browser.
- Large displayed photos defer fetching until within 300 px of the viewport. Private images use IndexedDB, account-scoped keys and deduplicated requests. Immutable image paths retain bytes across reloads; short signing leases recheck access online at most 55 seconds after the previous check. Signed URLs are not persisted, PDFs are not cached, and private downloads use `cache: no-store` to avoid another HTTP-cache copy. Sign-out/account switches purge other owners; Settings can clear the cache. Cached bytes expire after 24 hours and are removed on subsequent maintenance. Eviction limits the store to 160 images and 64 MB; storage failure falls back to normal downloads.
- Display-photo uploads are resized to a maximum dimension of 1600 px and encoded to WebP when this saves bytes. Chat attachments preserve originals. Bundled public images are already part of the Android package; web shell/public-asset caching is bounded to 100 entries and old shell-cache versions are removed.
- Kotlin notification checks back off from 30 seconds to five minutes when quiet, add jitter, back off on network failures, and stop on revoked credentials. Android's foreground-service duration restrictions still apply. This remains polling, not instant background push.
- Completed AI mentions stop polling. Pending mentions use a bounded retry window instead of polling every four seconds forever.

## Hosting requirements

Current official references (reviewed 30 November 2026):

- [Realtime limits](https://supabase.com/docs/guides/realtime/limits): Free allows 200 concurrent connections and 100 messages/sec; standard Pro allows 500 and 500/sec. These are concurrency/throughput limits, separate from registered users. Larger limits need suitable project configuration and possibly support approval.
- [Monthly active users](https://supabase.com/docs/guides/platform/manage-your-usage/monthly-active-users): the published Free MAU allowance alone does not establish database, media, Realtime or AI capacity.
- [Egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress), [Realtime usage](https://supabase.com/docs/guides/realtime/pricing), and [platform billing](https://supabase.com/docs/guides/platform/billing-on-supabase): image traffic, storage, notification function invocations, peak sockets and total broadcasts need separate budgets. Do not assume a free project can carry a 15,000-user social product.
- NVIDIA's shared free endpoint has provider-side quotas and availability constraints. Per-member AI quotas and the labelled on-device fallback remain; provider capacity must be agreed and tested independently before a launch.

Planning example, not observed traffic: 15,000 registered users, 3,000 daily active, and 300 simultaneously active tabs. At 20 messages/sec delivered to ten recipients, roughly 200 notification invalidations/sec already exceed the documented Free message rate. Private realtime needs an appropriate plan; fallback polling preserves eventual updates if transport fails. At 300 visible clients, notifications' slow fallback alone produces roughly 4–5 reads/sec, before chats and event reads. Native background checks add separate Edge Function usage.

## Verification and launch gate

Run the dev server on port 4181 and use dedicated adult QA accounts in ignored `judging-accounts.local` and public project configuration in `.env.local`:

```
PLAYWRIGHT_MODULE=/path/to/playwright node tests/inbox-cache.cjs
node tests/inbox-live.cjs
```

No test package is added to the shipped app. The browser test verifies mobile/desktop layout, search/filtering, cache deduplication and persistence, 64 MB/160-item eviction, revoked-image access after lease expiry and sign-out purge. The live test verifies pagination, filtering, anonymous denial, foreign-channel denial, actual private Broadcast delivery, and unread previews. Live-test message IDs are recorded in `/tmp/kesar-scale-fixture.json`; remove those exact fixture messages and associated notifications after testing. These are functional checks on a small real dataset, not a scalability benchmark.

Before launch, create an isolated staging project with representative data for 15,000 members, relationships, messages and media metadata. Run a mixed workload in steps of 50, 150 and 300 concurrent users, then test the actual expected peak. Include private channel joins/reconnects, inbox pagination, event discovery, message writes and small-group fanout; measure auth and AI separately. Proposed acceptance targets: p95 inbox/search under 500 ms at the API, p95 live delivery under two seconds, errors under 1%, stable database CPU below 70%, and no sustained replication or network backlog. These are targets, not results. Inspect RLS query plans and database reports with the same distributions and permissions. A higher target, including 15,000 simultaneous clients, requires a separately sized hosting configuration and dedicated load test.

The latest 100-message window is not a full chat archive. Full-history pagination, automated content-moderation operations, notification retention, and production capacity monitoring remain separate work before broad public rollout.
