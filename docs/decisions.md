# Decisions

Choices that change or clarify the original requirements in `docs/requirements/`. When a decision here conflicts with those documents, this file wins. Add new decisions at the bottom. Never renumber old ones.

## D-1 · A person can belong to many networks

**Decided:** 2026-11-06 by product owner

The requirements gave each person a single `networkId`. Instead, one person record represents one real human, linked to any number of networks through a `network_members` table. A cousin who is also a coworker is one profile shown in both networks.

- Relationships belong to people, not networks, so they show up in every network both people are in.
- Deleting a network removes memberships. People who are left with no network are deleted too, and the confirmation dialog says how many.
- Events can optionally be tied to a network but can include people from any network.

## D-2 · Every user has a "Me" person

**Decided:** 2026-11-06 by product owner

Each account gets a self person (`persons.is_self = true`), created automatically at sign-up. It lets users record relationships to themselves ("Sarah is my sister-in-law"), which the study prompt "How is X related to you?" needs. The self person shows as "You", appears in every network, and cannot be deleted.

## D-3 · Facebook and LinkedIn: file import, not APIs

**Decided:** 2026-11-06 by product owner

Facebook and LinkedIn no longer give regular apps access to a user's friends or connections. So:

- **LinkedIn:** import the `Connections.csv` file LinkedIn lets every user export (KT-32).
- **Facebook:** contact import dropped.
- **Login:** Email, Google and Apple only. Facebook and LinkedIn login are dropped from the MVP since they no longer serve import. They can be added later if users ask for them.

## D-4 · Build order: core loop first

**Decided:** 2026-11-06 by product owner

Milestones (see `docs/roadmap.md`):

- **M0 Foundation**
- **M1 Core Loop:** auth, networks, people, relationships, study
- **M2 Full MVP:** search, events, import, duplicates, graph, reminders
- **M3 Polish & Launch:** org chart, map, quality passes, App Store

Org chart and map view, listed as MVP in the PRD but P1 in the backlog, go in M3.

## D-5 · Work is tracked in GitHub Issues

**Decided:** 2026-11-06 by product owner

One issue per ticket (`KT-xx`), grouped under one epic issue per milestone. Each ticket gets its own branch and pull request. `docs/roadmap.md` is the index.

## D-6 · Expo Router instead of hand-written React Navigation

**Decided:** 2026-11-06 by engineering (can be revisited)

Expo Router is Expo's default and is built on React Navigation, so it still gives us tab and stack navigation. It also gives us deep links (needed for notification taps and password reset) with no extra code. Screens live in `src/app/` as files.

## D-7 · Relationships are stored once per pair

**Decided:** 2026-11-06 by engineering

The tickets suggested inserting two rows (one per direction). Instead each relationship is one row with `type` (from source's point of view) and `inverse_type` (from target's). Both people's screens read the same row. That way the two directions can never drift apart, and edits or deletes touch one row. Labels for either side come from the relationship-type module (KT-19).

## D-8 · Tooling

**Decided:** 2026-11-06 by engineering

- npm as the package manager
- Forms: react-hook-form + zod
- Lists: FlashList
- Images: expo-image
- Graph view: d3-force for layout, drawn with react-native-svg
- Tests: Jest + React Native Testing Library for the app, pgTAP via `supabase test db` for database security rules

## D-9 · Groups are tags

**Decided:** 2026-11-06 by engineering

The PRD lists both "tags" and "groups" on a person with no difference in behavior. For the MVP they are one thing, **tags**, shown in the UI as "Groups & tags". A separate groups concept can be added later if needed.

## D-10 · Notification IDs live on the device

**Decided:** 2026-11-06 by engineering

The tickets stored local notification IDs on the person record. Those IDs only mean something on the device that scheduled them, so they are kept in device storage. The app re-syncs all reminders on launch. The database only stores whether a reminder is on.

## D-11 · Password reset uses PKCE and a gate-exempt reset screen

**Decided:** 2026-11-06 by engineering (KT-08)

The Supabase client uses the PKCE flow, so reset emails land on `<redirectTo>?code=...` and the app exchanges the code on the device that asked for the reset. `src/features/auth/recoveryLink.ts` also accepts `token_hash` and implicit-token links. The `(auth)/reset-password` route is exempt from the auth gate's redirects (so a cold-start deep link is not bounced before it is processed), and the session store has a `recovery` flag that pins a recovery session to that screen until the new password is saved. The forgot-password screen always shows the same confirmation so it never reveals which emails have accounts.

## D-12 · People lists narrow relationships on the client (for now)

**Decided:** 2026-11-06 by engineering (KT-16)

`listNetworkPeople` loads the network's people, then all of the user's relationships (RLS-scoped), and keeps only those among the listed people in the app. This avoids long `in (...)` URLs. PostgREST returns at most 1,000 rows per request, so an account with more than ~1,000 relationships needs a SQL view or RPC instead; revisit in the performance pass (KT-42). Counts shown on network cards and the people list exclude "You".

## D-13 · Photos upload on Save, not on pick

**Decided:** 2026-11-06 by engineering (KT-15)

A picked photo is cropped square, resized to at most 500x500 and encoded as JPEG (0.8) on the device, then held locally until the person form is saved. After the person row exists, the photo is uploaded to `avatars/{owner_id}/{person_id}.jpg` (upsert) and `photo_path` is set. This avoids orphaned uploads on cancel and works the same for new and existing people. If only the photo step fails, the person is still saved and the user is told to retry. Signed URLs last 1 hour and are cached for 50 minutes; the disk-cache key is `{photo_path}?v={updated_at}` so a replaced photo (same path) refreshes.

## D-14 · Global search runs on the server, recent searches on the device

**Decided:** 2026-11-06 by engineering (KT-27)

Unlike the per-network list (D-12), global search covers every person, tag and note, so it is a SQL function, `search_people(q, max_results)` (security invoker, authenticated only). It matches names (prefix, substring, trigram similarity), tags, job title and notes, ignoring case and accents with `unaccent`, and ranks names above tags above job title above notes. Archived people are excluded; "You" is included. No extra index: `unaccent()` is only STABLE so it cannot back an expression index, and the search is already limited to one owner's rows (about 30 ms for 500 people locally). Revisit with an immutable unaccent wrapper plus trigram indexes if accounts grow into the many thousands. Queries under 2 characters are not sent and typing is debounced by 200 ms.

Recent searches (last 8) are stored on the device only, in the same chunked SecureStore wrapper as the auth session (localStorage on web), under a per-user key.

## D-15 · Archive, delete and the person menu (KT-17, KT-18)

**Decided:** 2026-11-06 by engineering

- Archiving sets `archived_at`; it is reversible ("Restore" in the banner on an archived person or in the menu) and needs no confirmation. Deleting is permanent (relationships and memberships cascade) and always asks first, saying how many relationships go too. The self person can be neither archived nor deleted (D-2): `archivePerson` and `deletePerson` filter on `is_self = false`, and the screen hides the menu.
- Archived people are hidden from network lists unless "Show archived" is on (then greyed with an "Archived" badge, still openable). They are not counted on network cards or in "N of M".
- "Remove from <network>" appears only when the detail screen was opened from that network (`?networkId=`). If it is the person's last network, the app warns and offers "Delete <name>" or "Remove anyway". The warning uses "them", since pronouns are free text.
- The "..." menu and the last-network warning use an in-app `ActionSheet` (the delete confirmation uses `ConfirmDialog`), not `Alert`, which does nothing on web. Switching between modals waits for the first to close on iOS.
- Relationship wording on the detail screen: badges are from the person's side ("Cousin of Maria", "Your parent" when the other end is You, as in the list); connection rows say what the connection is to this person ("Bob's child", "Your sister" on the self person's page).

## D-16 · Reminders schedule only the next occurrence and re-sync often (KT-36)

**Decided:** 2026-11-06 by engineering

Consistent with D-10 (no change to it): reminders are one-off date-trigger local notifications for the **next** occurrence of each birthday or anniversary, not repeating triggers. iOS allows 64 pending notifications and repeating triggers cannot carry lead days or Feb 29 rules, so the app plans up to 60 soonest reminders and rebuilds the whole schedule on sign-in, every foreground and after any person change. Our notifications are recognised by `data.kind = 'knowthem-reminder'` (and IDs saved per user in device storage), never by IDs in the database. The notification permission prompt appears the first time a Remind me switch is turned on, not at launch; the app stores no permission state. The self person is never reminded.

## D-17 · Reminder settings are a fixed set of choices, stored in profiles.settings (KT-37)

**Decided:** 2026-11-06 by engineering

Reminder settings live in `profiles.settings.reminders` (jsonb, no migration). Lead time is one of Same day, 1 day, 3 days or 1 week before; time of day is one of 8am, 9am, 12pm or 6pm. The reader still accepts any hour 0-23 and lead up to 30 days, so other values written later are not lost. Writes merge into `reminders` and keep every other settings key. The monthly "new people" summary is stored as `reminders.monthlySummary` (default off) but nothing schedules it yet; that belongs to the KT-28 follow-up. Turning a Remind me switch on asks for notification permission the first time, as D-16 says.

## D-18 · Graph view: tap centers, labels read from the centered person (KT-35)

**Decided:** 2026-11-07 by the product owner (interaction) and engineering (details)

The network screen has a List | Graph switch; the graph shows everyone in the network (archived people never, list search and filters do not apply). **Tap** a person to center on them: their relationships turn into bold, labeled lines and everyone else fades; tap a connected person to hop to them; tap empty space to return to everyone. **Double-tap, long-press** or the **View profile** button opens the profile (a plain tap does not, which overrides the "tap opens person detail" line in the original ticket). Line labels say **what the connected person is to the centered person** ("Sarah's mother is Mom": the line to Mom reads Mother), the same direction as the profile page. Several relationships between two people share one line ("Sibling · Coworker"). The layout is computed once per data change and never moves while hopping. Networks over 100 people start centered on You and show only people within 2 relationships, with a Find person search. The List/Graph choice is remembered per network while the app runs.

## D-19 · Contacts import choices (KT-31)

**Decided:** 2026-12-08 by engineering (the product owner can revisit)

Contacts are imported into one chosen network. A contact needs a first name (company-only cards are skipped). Birthdays without a year are left out, because birthdates need a year for now, and the summary says how many. Photos are off by default ("Include photos" copies them, slower). A contact already imported (same contact id in `external_ids.contacts`) shows as "Already in KnowThem" and cannot be picked again. A possible duplicate defaults to Skip; "Import anyway" imports it. "Select all" picks only plain new rows in the current search. Birthday reminders start off for imported people. The app asks only for read access (`WRITE_CONTACTS` is blocked on Android).

## D-20 · Study decks: what goes in, and offline-safe sessions (KT-22)

**Decided:** 2026-12-08 by engineering (the product owner can revisit)

- **Sources:** Everyone, a network, a group or tag, recently added (the last 30 days) and an event. "Study these" on New this month studies people added since the start of the month, so it matches that screen. You are never in a deck.
- **Cards:** every person gets one card for each prompt their data supports ("Who is this?" needs a photo, "How is X related to you?" a direct relationship to You, "What does X do?" a job title, "Which group is X in?" a tag), plus one "How are X and Y related?" card per relationship between two people in the deck. There is no cap on deck size; people can stop at any time. Cards are shuffled at Start, and the same person never comes up twice in a row when another order allows it.
- **People with nothing to ask about** are left out of the deck, and the preview says how many and how to include them.
- **Unlock:** study opens once the account has 3 people besides You and 1 relationship, counted across all networks.
- **Writes:** session and result ids are made on the device, and every write goes into a queue in device storage before it is sent (`features/study/queue.ts`). Writes are idempotent (insert-or-ignore by id; `ended_at` is only set when empty), so a dropped connection or a killed app never loses or doubles a session. `deck_params` stores the source plus the deck title.

## D-21 · Ending a study session and studying again (KT-23, KT-24)

**Decided:** 2026-12-08 by engineering (the product owner can revisit)

- **Quit** mid-deck asks first ("Stop studying? Your answers so far are saved."), sets `ended_at` and goes back to where study started, without the summary. Swipe back is off on the flashcards and the summary so a session is not left by accident.
- **Study again** is a new `study_sessions` row with the same source and title, holding only the cards rated Sort of or Didn't know, reshuffled. It is hidden when every card was rated Knew it.
- **Done** goes back to where study started (the network, the Study tab, New this month or the event).
- Rating buttons show a mark and a word as well as their color (green, amber, red), so color is never the only signal.

## D-22 · Study history and a person's progress (KT-26)

**Decided:** 2026-12-08 by engineering (the product owner can revisit)

- **History** lists the latest 100 sessions, newest first: deck name, date, cards rated and % rated Knew it. A session quit before any rating shows "No cards rated". Sessions still waiting in the device queue appear once they are sent.
- **Person detail** gets a "Study" section (not on You): "Last reviewed 3 days ago" (by the day the session started, not when the result reached the server), the latest 6 ratings as marks oldest first, and a trend once there are at least 4 ratings: Knew it counts 2, Sort of 1, Didn't know 0; if the newer half averages half a point or more above the older half it is "Getting better", that much below is "Slipping", otherwise "Holding steady". "Not studied yet" when there are no ratings.

## D-23 · Onboarding (KT-25)

**Decided:** 2026-12-08 by engineering (the product owner can revisit)

- **One route, six steps** (`/onboarding`, `features/onboarding/`): Welcome, Your first network, Add people, Connect them, Your network, Try study mode. The step is local state (E2-03); the person form and the relationship flow are reused full-screen over the current step and return to it.
- **Skip** is on steps 3 to 6, so every user who finishes has a network. Back is offered from step 3 on. Skip, "Maybe later", "Go to my networks" and "Start studying" all set `profiles.onboarding_complete` and land on the Networks tab; "Start studying" then opens the deck preview for the new network. If saving the flag fails, the user stays on the step with a message.
- **People:** the screen asks for 3, the number that unlocks study mode (D-20); Next needs at least 1. Added people come from the network's own list, not local state, so they appear in the network list and survive an app restart.
- **Restart safety:** if the user already has a network when step 2 opens (for example the app was closed mid-onboarding), it offers "Continue with" that network, oldest first, with "Create a different network" below, instead of making a second one silently.
- **Study step:** "Start studying" shows only when study is unlocked; otherwise the step says what is missing (D-20's message) and offers "Go to my networks".
- **Returning users:** decided by the flag alone. Accounts created before onboarding existed keep whatever the flag says. The gate still lets a finished user open `/onboarding` by link, and finishing does not trigger a gate redirect, so the screen does its own navigation.
- **Motion:** steps slide in horizontally (about a quarter second), and not at all with Reduce Motion on.
