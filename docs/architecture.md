# Architecture

How KnowThem is put together. Update this file when a ticket changes the structure or the data model.

## Stack

| Layer        | Choice                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| App          | React Native + Expo (latest stable SDK), TypeScript strict                                                        |
| Routing      | Expo Router (file-based; built on React Navigation)                                                               |
| Server state | TanStack Query                                                                                                    |
| Client state | Zustand (session, study deck, UI prefs)                                                                           |
| Forms        | react-hook-form + zod                                                                                             |
| Backend      | Supabase: Postgres, Auth, Storage, Edge Functions                                                                 |
| Device APIs  | expo-image-picker, expo-contacts, expo-notifications, expo-secure-store, expo-apple-authentication, expo-location |
| UI           | Own design system (`src/components`), FlashList, expo-image, Reanimated, Gesture Handler, react-native-svg        |
| Tests        | Jest + React Native Testing Library; pgTAP for the database                                                       |
| Builds       | EAS Build / Submit                                                                                                |

## Folder layout

```
src/
  app/            Routes (Expo Router). Thin: compose feature components, no data logic.
    (auth)/       Welcome (index), login, sign-up, forgot-password, reset-password (handles the emailed link; exempt from the gate redirect)
    (app)/        Signed-in area: Stack over tabs
      (tabs)/     networks (home), search, study, events, settings
      network/[id], person/[id] (+ /edit), person/new, relationship/new (modal), me (own profile),
      study/deck, study/session, study/complete, event/[id], onboarding
  components/     Design-system components (Button, Avatar, ...). No data fetching.
  features/       One folder per domain: networks, people, relationships, graph, study, events, import, notifications, onboarding, auth
    <feature>/
      api.ts        Supabase calls (the only place that talks to the database)
      hooks.ts      TanStack Query hooks wrapping api.ts
      components/   Feature-specific UI
      *.test.ts     Tests next to the code
  lib/            supabase.ts (typed client), secureStorage.ts (chunked session storage; `deviceStorage` for small per-device values), queryClient.ts, queryKeys.ts
  store/          Client state. Zustand stores: session.ts (mirrors Supabase auth), uiPrefs.ts, and the pure auth-gate rule (gate.ts)
  constants/      Design tokens
  types/          database.ts (generated) and shared types
supabase/
  migrations/     SQL migrations (never edit an applied one; add a new one)
  tests/          pgTAP tests for security rules and functions
  functions/      Edge Functions (e.g., delete-account)
  seed.sql        Demo data for local development
docs/             Requirements, decisions, roadmap, setup guides
```

## Data model

All tables have `id uuid` primary keys (except join tables), `created_at`, and where editable `updated_at` (kept current by the shared `set_updated_at()` trigger). Every user-owned table, join tables included, carries `owner_id` (default `auth.uid()`, cascades from `auth.users`), and Row Level Security allows each command only when `owner_id = auth.uid()` (`profiles` uses `id`). The `anon` role has no access to anything in `public`. Schema lives in `supabase/migrations/`; generated types in `src/types/database.ts`.

```
profiles            id (= auth.users.id), display_name, onboarding_complete, settings jsonb
networks            id, owner_id, name (<= 50), type (family|friends|work|custom), color, description
persons             id, owner_id, is_self, first_name, last_name, preferred_name, photo_path,
                    pronouns, birthdate, birthday_reminder, anniversary_date, anniversary_reminder,
                    location_city, location_lat, location_lng, job_title, company, department,
                    notes, tags text[], fun_facts, conversation_starters,
                    import_source (manual|contacts|linkedin), external_ids jsonb, archived_at
network_members     network_id, person_id, owner_id, added_at              (PK: network_id, person_id)
relationships       id, owner_id, source_person_id, target_person_id, type, inverse_type,
                    custom_label, inverse_custom_label, notes                                    (unique: source, target, type)
custom_relationship_types  id, owner_id, label, inverse_label             (unique per owner: lower(label))
events              id, owner_id, network_id (nullable), name, event_date, location, description
event_persons       event_id, person_id, owner_id                          (PK: event_id, person_id)
study_sessions      id, owner_id, deck_type, deck_params jsonb, started_at, ended_at
study_results       id, owner_id, session_id, person_id, prompt_type, result (knew|sortof|didnt),
                    response_time_ms
duplicate_dismissals owner_id, person_a_id, person_b_id                    (PK: all three; a < b)
```

Key rules:

- **Many-to-many people ↔ networks** (D-1). Network person counts come from the `networks_with_counts` view (security invoker, so RLS applies), which counts `network_members` rows excluding archived people and the self person. Deleting a network goes through `delete_network(network_id)`, which also deletes people left in no network and returns how many. The delete confirmation previews that number with `count_people_only_in_network(network_id)` (same rule, read-only, security invoker).
- **One row per relationship** (D-7). `type` is what the source is to the target ("parent"), `inverse_type` what the target is to the source ("child"). To find someone's connections, query `source_person_id = X OR target_person_id = X`. Read `type` when X is the source and `inverse_type` when X is the target.
- **Self person** (D-2) is created by a trigger when an auth user is created, along with the profile row. At most one per owner, `is_self` can't be changed, and RLS doesn't let it be deleted. The app shows it in every network; it needs no `network_members` rows.
- **No cross-user links.** Parents expose a unique `(owner_id, id)`, and children reference them with composite foreign keys `(owner_id, parent_id)`, so a membership, relationship, event attendee, study result or dismissal can only link rows of the same owner.
- **Cascades.** Deleting a person removes their memberships, relationships, event attendance, study results and dismissals. Deleting a network removes its memberships; its events keep existing with `network_id` cleared.
- **Search.** Trigram (`pg_trgm`) indexes on `first_name`, `last_name` and `preferred_name`.
- **Photos** live in the private `avatars` bucket at `{owner_id}/{person_id}.jpg` and are shown through signed URLs. Storage policies only allow objects under the caller's own `{auth.uid()}/` folder.
- **Merges and other multi-step changes** run as Postgres functions so they happen in one transaction.

## Environments

| Environment | Supabase                       | Used for                                                                                            |
| ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------- |
| Local       | `npx supabase start` (Docker)  | Development, tests, CI                                                                              |
| Hosted      | Project `mpbmcgyknbpriwhanait` | Device testing, TestFlight, production (a separate production project may be created before launch) |

App config comes from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`) in `.env` (never committed). The publishable key is safe to ship in the app. The **secret / service role key must never** be in the app or the repo.

## Data layer

- **Client:** `src/lib/supabase.ts` creates the typed client (`createClient<Database>`) from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and throws a clear error at startup if either is missing. Auto token refresh starts and stops with the app's foreground/background state (native only).
- **Session persistence:** `src/lib/secureStorage.ts` stores the auth session in expo-secure-store on native, split into 500-character chunks (`key.0..n` plus `key.count`) because SecureStore values are limited to about 2KB; stale chunks are removed on overwrite and remove. On web it uses `localStorage`.
- **Server state:** TanStack Query (`src/lib/queryClient.ts`: 30s stale time, one retry for queries, none for mutations; app foreground counts as focus). Keys are built from `src/lib/queryKeys.ts`. Online status is not wired yet because no netinfo package is installed.
- **Client state:** `src/store/session.ts` (`status: loading | signedOut | signedIn`, `session`, `userId`, `onboardingComplete`) subscribes to `supabase.auth.onAuthStateChange` via `initSession()` (called once in the root layout) and reads `profiles.onboarding_complete` after sign-in. `getGateRedirect` (`gate.ts`) never redirects while `loading`; the root layout shows a blank screen until then.
- **Feature pattern:** `src/features/<feature>/api.ts` (plain async Supabase calls, throw on error) and `hooks.ts` (useQuery / useMutation). See `src/features/profile/` for the example.
- **Auth (KT-07):** `src/features/auth/` holds `api.ts` (signUp/signIn/signOut), `hooks.ts` (mutations), `schemas.ts` (zod schemas used with react-hook-form), `errors.ts` (`mapAuthError`, Supabase errors to plain-language messages) and shared form pieces (`AuthLayout`, `FormTextField`, `FormError`). Screens never read the sign-in result: success arrives through `onAuthStateChange`, and the route gate moves the user. If the project requires email confirmation, sign-up returns no session and the screen shows "Check your email to confirm".
- **People list (KT-16):** `network/[id]` renders `features/people/components/NetworkPeopleScreen`. `listNetworkPeople(networkId)` runs three parallel queries (network members, the self person who belongs to every network without a membership row, and the user's relationships narrowed to pairs inside the list), cached under `['persons', { networkId }]`. Sorting, row labels (`primaryLabel`: "Your cousin", else "Cousin of Maria", else job title) and search/filter (`filterPeople`) are pure functions in `features/people/listing.ts`; search and filters run on the device with no network calls. Rows are virtualised with FlashList, so jest loads `@shopify/flash-list/jestSetup` and transforms the package (`transformIgnorePatterns` in `package.json`).
- **Events (KT-29):** `src/features/events/` follows the feature pattern. `listEvents` reads `events` with an embedded `event_persons(count)` (one query); `getEvent` embeds the attendees' basic person fields. The Events tab (`EventsHome`) splits the list with the pure `groupEvents(events, today)` (`grouping.ts`; today counts as upcoming), and `dates.ts` holds `formatEventDate` ("Sat, Dec 20") and `formatRelativeDay` ("in 6 days", "3 weeks ago"). Routes: `event/new` and `event/[id]/edit` are modals sharing `EventFormScreen`; `event/[id]` is the detail. The form requires name and date (the column is nullable, so undated rows still list, last under Upcoming). Attendees (KT-30): `event/[id]/attendees` is a modal picker (`AttendeePickerScreen`) listing every non-archived person (`listAllPeopleForPicker`, networks embedded; You included) with instant accent-insensitive search, network filter chips and Select all in view / Clear, driven by the pure helpers in `attendeePicker.ts`. Save calls `setEventAttendees(eventId, personIds)`, which diffs against the current `event_persons` rows and only inserts or deletes the difference (idempotent), then invalidates `events`. "Study for this event" opens `study/deck?eventId=…`; the preview loads the event with `useEvent` and passes its attendee ids to `buildDeck`, so the deck holds only attendees (never You) (KT-30).
- **Graph view (KT-35):** `network/[id]` switches between `NetworkPeopleScreen` and `features/graph/components/NetworkGraphScreen` with a `SegmentedControl`; the choice is per network in `store/uiPrefs` (`networkView`, in memory). Data is the same `useNetworkPeople` query as the list. Pure modules: `model.ts` (`buildGraph`: nodes, one edge per related pair, `edgeLabel`, `nodeAccessibilityLabel`), `layout.ts` (deterministic d3-force layout, self pinned at the origin, unrelated people on an outer ring, `fitTransform`), `window.ts` (large networks: over 100 people, 2-hop window), `hitTest.ts` (tap → person) and `state.ts` (tap/hop/find reducer). `GraphCanvas` draws lines with react-native-svg and people as `Avatar` views inside one Reanimated-transformed view; pan, pinch, tap, double-tap and long-press are react-native-gesture-handler v3 hooks, and the root layout is wrapped in `GestureHandlerRootView`. Jest maps d3 packages to their CommonJS builds and uses a small Reanimated stand-in (`jest.setup.ts`). See D-18.
- **Global search (KT-27):** the Search tab renders `features/search/components/SearchScreen`. `searchPeople(query)` calls the `search_people` SQL function (migration `20261106000009`), which returns ranked people with their networks and the matched field; `useSearchPeople` debounces by 200 ms, skips queries under 2 characters and keeps the previous results while loading (`['search', query]`). Recent searches live in a zustand store persisted through `lib/secureStorage` (`features/search/recent.ts`). See D-14.
- **New this month (KT-28):** the Networks home renders `features/people/components/NewThisMonthSection` above "Your networks" when anyone was added this month (hidden otherwise). `listNewThisMonth(now)` in `features/people/api.ts` is one query (non-archived, not You, `created_at >=` the start of the current local month, networks embedded through `network_members`), cached under `['persons', 'newThisMonth', monthStart]`. The pure helpers (`startOfMonth`, `formatAddedDate`, `newPersonLabel`) are in `features/people/newThisMonth.ts`. "See all" opens `people/new-this-month` (`NewThisMonthScreen`), which has "Study these" (`/study/deck?deck=recent` with `since` at the start of the month).
- **Contacts import (KT-31):** `import/contacts?networkId=` renders `features/import/components/ImportContactsScreen` (reached from the network header and the empty people list; hidden on web, where expo-contacts has no implementation). The pipeline is source-agnostic so KT-32 (LinkedIn CSV) can reuse it: a source maps its records to `ImportCandidate`s (`types.ts`; contacts in `contactMapping.ts`), `review.ts` classifies them as new, already imported (matched on `persons.external_ids[source]`, listed by `listImportedSourceIds` in `import/api.ts`) or possible duplicate (`checkImportBatch` from KT-33, also within the batch), and `importer.ts` creates people one by one through `createPerson(fields, networkIds, source)`, which sets `import_source` and `external_ids`, keeping going past failures. `contacts.ts` is the only file that touches expo-contacts (SDK 58 class API, `Contact.getAllDetails`, read in pages of 200; photos are fetched per person only when "Include photos" is on). See D-19.
- **Study decks (KT-22):** the Study tab renders `features/study/components/StudyHomeScreen` ("What do you want to study?": Everyone, Recently added, each network, each tag, with counts), or a locked explanation until there are 3 people and a relationship. Every way into study opens `study/deck` (`DeckPreviewScreen`), whose params (`networkId`, `eventId`, `tag`, `deck=recent` with an optional `since`) are read by `parseDeckParams` (`source.ts`). `getStudyData()` loads everyone not archived (with networks) and all relationships in two queries, cached under `['persons', 'study']`; decks are built on the device by the pure `buildDeck` (`deck.ts`: `selectPeople`, `cardsForPerson`, `buildCards`, `shuffleCards`). Start calls `useStartStudySession`, which puts the deck in the zustand `useStudyStore` (`store.ts`) and queues the `study_sessions` row through `studyQueue` (`queue.ts` + `writeOps` in `api.ts`; see D-20), then replaces the preview with `study/session`.
- **Flashcards (KT-23):** `study/session` renders `FlashcardScreen` (no header, no swipe back; Quit asks first with `ConfirmDialog`). It reads the deck and position from `useStudyStore` (`index`, `ratings`), shows "Card 3 of 12" and a progress bar, and the `Flashcard` component flips with Reanimated (rotateY 0 to 180 over `FLIP_MS`, each face hidden past 90° so both never show). Reveal or a tap flips the card; only then do the three rating buttons appear (Knew it / Sort of / Didn't know, each with a mark and a word as well as its color). `useRateCard` moves the store on and queues the `study_results` row with the time since the card was shown; after the last card, or on Quit, `useEndStudySession` queues `ended_at` once, and the finished deck replaces the screen with `study/complete`. Pure helpers (`progressLabel`, `responseTime`, `countRatings`, `lowConfidenceCards`, `percentKnew`) are in `session.ts`.
- **Session complete (KT-24):** `study/complete` renders `SessionCompleteScreen` (no header, no swipe back): the deck title, "You knew 8 of 12 cards (67%)", a stacked bar plus a legend with a mark, a word and a count per rating (counts come from `countRatings` over the store's ratings). It makes sure `ended_at` is queued. Study again (shown only when something was rated Sort of or Didn't know) starts a new session with the same source and title and only those cards (`lowConfidenceCards`, reshuffled) and replaces the screen with `study/session`. Done clears the store and goes back, which lands where study started, because the preview, the flashcards and the summary each replace the one before.
- **Study history (KT-26):** the Study tab links to `study/history` (`StudyHistoryScreen`). `listStudyHistory()` reads the latest 100 `study_sessions` with their ratings embedded (`results:study_results(result)`, one query) under `['studyHistory']`; the pure `summarizeSessions` (`history.ts`) sorts newest first and works out the deck name (saved title, else from `deck_type`), cards rated and % knew. Person detail shows a "Study" section (not for You) from `PersonStudyStats`: `getPersonStudyResults(personId)` reads the person's latest 50 ratings, each dated by its session's start, under `['studyHistory', 'person', id]`, and `personStudyStats` gives the last review, the latest 6 ratings and a trend (D-22). Both refetch on every visit, so new sessions appear once the device queue has sent them.
- **Tests:** `jest.setup.ts` mocks `@/lib/supabase` with `src/lib/__mocks__/supabase.ts` so unit tests never hit the network; control it with `fakeSupabase` from `@/test-utils/fakeSupabase`.

## Notifications (KT-36)

Birthday and anniversary reminders are local notifications (`expo-notifications`); nothing is pushed from a server. Per D-10 the database only stores whether a reminder is on (`birthday_reminder`, `anniversary_reminder`); no notification IDs or permission state are stored there. Everything lives in `src/features/notifications/`:

- **`plan.ts` (pure, unit-tested):** `planReminders(people, settings, now)` returns the next occurrence of each enabled date as `{ personId, kind, fireAt, title, body }`, sorted by `fireAt` and capped at 60 (iOS keeps 64 pending). It skips archived people and the self person, applies lead days and the local hour, moves Feb 29 to Feb 28 in non-leap years, and moves to next year when this year's fire time has passed. `parseReminderSettings` reads `profiles.settings.reminders` (`birthdays`, `anniversaries`, `leadDays`, `hour`, `monthlySummary`) with defaults (on, on, 0, 9, off). `mergeReminderSettings` merges a patch into that object and keeps every other settings key.
- **`scheduler.ts`:** `syncReminders()` reads reminder-enabled people (one query) and the settings, cancels every previously scheduled KnowThem reminder, schedules the plan with date triggers and saves the IDs. Reminders are found by a `data.kind = 'knowthem-reminder'` tag on the notification itself, plus the IDs kept in device storage (`knowthem.reminderIds.<userId>`), so a stale or foreign ID can never be missed. It never asks for permission; without permission it just cancels. Because only the next occurrence is scheduled, it re-runs on sign-in/session restore, every foreground (`AppState`), and after person create/update/archive/restore/delete/remove-from-network (`requestReminderSync()` in the people mutation hooks). Calls are debounced (1.5 s) and serialised so rapid edits don't thrash or double-schedule. Sign-out cancels everything (`requestReminderCancel`).
- **Permissions (`permissions.ts`):** requested only when a Remind me switch is first turned on and the OS status is undetermined. If denied, the person form shows an inline hint with "Open Settings".
- **Settings (KT-37):** Settings > Notifications (`src/app/(app)/settings/notifications.tsx`, `features/notifications/components/NotificationSettingsScreen.tsx`). Writes go through `updateReminderSettings` (api.ts) and `useUpdateReminderSettings` (hooks.ts): optimistic cache update, one write at a time (TanStack `scope`), `requestReminderSync()` on success. The system permission state (`useReminderPermissionStatus`) is read on every focus and shown as on, off (Open Settings), or not asked (Turn on).
- **Tapping (`routing.ts`, `hooks.ts`):** notification `data.personId` becomes `/person/<id>`. `useLastNotificationResponse` covers cold start and taps while running; navigation waits for the auth gate (signed in, onboarding done, not in recovery).
- **Web:** `supportsNotifications` is false, so every function is a no-op.
- **Foreground:** `setNotificationHandler` shows banners while the app is open.
- **Dev tool:** a "Test reminder in 1 minute" button on the Settings tab, under `__DEV__` only, schedules an untagged one-off for the first person with a birthday.

## How we verify work

- **Automated:** lint, typecheck, unit/component tests, database tests. All run in CI on every PR.
- **Visual (cloud sessions):** Claude runs the web build and screenshots screens with Playwright.
- **Native (developer):** iOS simulator or device via a development build (`npx expo run:ios`) for animations, camera, contacts, notifications and Apple sign-in.
- **Person detail (KT-17/18):** `person/[id]` renders `features/people/components/PersonDetailScreen`. `getPersonDetail(id)` runs the person, their networks and their relationships (`or` filter) in parallel, then the other people in one `in (...)` query, cached under `['person', id, 'full']`. Date maths (`daysUntilNext`, Feb 29 on Feb 28 in non-leap years) is in `features/people/dates.ts`; wording and section helpers are in `features/people/detail.ts`. Archive, restore, delete and remove-from-network are in `features/people/api.ts` with matching hooks that refresh lists, counts and the person.
