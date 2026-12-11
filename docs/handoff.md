# Handoff: KnowThem build status (2026-11-06)

For the next Claude session, running on the developer's Mac. Read this first, then `CLAUDE.md`, `docs/decisions.md` and `docs/architecture.md`.

## Your two goals

1. **Help the developer test on their iPhone through Xcode** and fix what they find.
2. **Continue the build** from where the cloud session stopped (see "What's left").

## Where things stand

- Repo: `bobbywenman/Connect`, default branch `main`. Everything finished is merged to `main`; CI (GitHub Actions: lint, typecheck, test, format) is green on `main`.
- On `main`: ~680 Jest tests, 143+ pgTAP database tests, all passing.
- Work is tracked as GitHub issues `KT-xx` (#5–#48) under 4 milestone epics (#1–#4). `docs/roadmap.md` maps ticket IDs to issue numbers (they are not always ID+4: KT-22 is #26, KT-23 is #29, KT-24 is #27, KT-25 is #28).
- The cloud session merged directly into `main` (no PRs) because the user asked it to; merge commits say `Closes #N`, which closed the issues. Keep that workflow unless the user says otherwise.

### Done (merged, issues closed)

| Ticket              | What it gives you                                                                                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| KT-01..06 (M0)      | Expo SDK 58 app, CI, design system, Expo Router nav + auth gate, Supabase schema/RLS/storage/seed, data layer (supabase-js, TanStack Query, zustand)                                                           |
| KT-07, KT-08        | Email sign up / log in / sign out; forgot + reset password (PKCE, `knowthem://reset-password`)                                                                                                                 |
| KT-11               | "Me" self person, Settings → My profile                                                                                                                                                                        |
| KT-12, KT-13        | Home network list (color cards, counts); create/edit/delete networks                                                                                                                                           |
| KT-14, KT-15        | Person form (progressive sections, many networks per person); profile photos (camera/library, private bucket, signed URLs)                                                                                     |
| KT-16               | People list per network (A–Z, You pinned, instant search, tag/relationship filters, FlashList)                                                                                                                 |
| KT-17, KT-18        | Person detail screen; archive / restore / delete / remove from network; "Show archived"                                                                                                                        |
| KT-19               | Relationship type catalog, inverse rules, label helpers, saved custom labels                                                                                                                                   |
| KT-27               | Global search (`search_people` SQL function, ~30 ms at 500 people)                                                                                                                                             |
| KT-29, KT-30 part 1 | Events list/detail/form; attendee picker                                                                                                                                                                       |
| KT-33               | Duplicate detection (warning on save, Settings → Possible duplicates)                                                                                                                                          |
| KT-36, KT-37        | Birthday/anniversary local reminders; Settings → Notifications (lead time, hour, toggles)                                                                                                                      |
| KT-20, KT-21        | Add-relationship 3-step flow (from person detail, or long-press a row in the people list); badge menu to change/remove                                                                                         |
| KT-35               | Graph view: List / Graph switch per network, tap to center and hop, double-tap / long-press / View profile opens (D-18)                                                                                        |
| KT-28               | "New this month" strip on the Networks home and a see-all screen (`people/new-this-month`) with "Study these" (merged 2026-12-08)                                                                              |
| KT-22               | Study deck builder: Study tab, deck preview (`study/deck`), pure deck generation, offline-safe session queue (D-20) (merged 2026-12-08)                                                                        |
| KT-23               | Flashcards (`study/session`): Reanimated flip, Reveal/tap, Knew it / Sort of / Didn't know, results queued offline-safe, Quit with confirm (merged 2026-12-08)                                                 |
| KT-24               | Session complete (`study/complete`): counts per rating with a bar, % knew, Study again with only Sort of / Didn't know cards, Done back to where study started (D-21) (merged 2026-12-08)                      |
| KT-30 pt 2          | Event study deck: "Study for this event" opens the deck preview with only that event's attendees (merged 2026-12-08)                                                                                           |
| KT-26               | Study history (`study/history`, from the Study tab): past sessions newest first with cards and % knew; person detail "Study" section with last reviewed, latest ratings and a trend (D-22) (merged 2026-12-08) |
| KT-25               | Onboarding (`/onboarding`): welcome, first network, add people, connect them, network preview, try study mode; progress dots, Skip on steps 3-6, sets `onboarding_complete` (D-23) (merged 2026-12-08)         |
| KT-31               | Import from phone contacts (`src/features/import/`): explain, permission, search and pick, choose network, duplicate check, summary (merged 2026-12-08; needs a device check)                                  |

### In progress

Nothing. The two WIP branches (`kt-28-new-this-month`, `kt-31-contacts-import`) were finished and merged on 2026-12-08.

## What's left (suggested order)

1. **Hosted Supabase setup** (needed before testing on a phone against the real backend), see "Phone testing" below.
2. **Device test pass** of current `main`; fix bugs (list of things never checked on a device is below).
3. **Study mode** is done (KT-22, 23, 24, 26, 30 part 2, merged 2026-12-08). Needs the device pass below.
4. **KT-25 onboarding** (#28) is done (merged 2026-12-08). Needs the device pass below.
5. **KT-09 Google** (#13) and **KT-10 Apple** sign-in (#14): blocked on the user creating a Google Cloud OAuth client and a paid Apple Developer account. Ask before starting.
6. M2 remainder: KT-32 LinkedIn CSV (#36), KT-34 merge profiles (#38; a `/merge?a=&b=` placeholder route exists), KT-35 graph view (#39).
7. M3: org chart, map, polish passes, account deletion (App Store requirement), EAS/TestFlight (#42–#48).

Small cleanups noticed along the way:

- Jest prints "A worker process has failed to exit gracefully" (tests pass). Find the leaking timer with `--detectOpenHandles`.
- Catalog labels read "Your niece / nephew", "Your aunt / uncle". Consider gendered or nicer wording.
- Epic issues #2–#4 have hand-written checklists; tick them or switch to sub-issues.
- Issue #10 (KT-06) text still says "anon key"; the project uses the publishable key.
- Dev-only buttons to remove or keep behind `__DEV__` before release: "Use demo account (dev)" (welcome), "Test reminder in 1 minute" (Settings). The "Finish onboarding (dev)" placeholder is gone (KT-25).
- Monthly "new people" summary notification: the setting is stored (`settings.reminders.monthlySummary`) but nothing schedules it yet.

## Phone testing (the developer's main ask)

The developer has a Mac with Xcode and an iPhone. Their local folder is `/Users/bobby/Documents/Dark House/Connect` and has a `.env` (never commit it).

### One-time backend setup (hosted project `mpbmcgyknbpriwhanait`)

1. `.env` needs `EXPO_PUBLIC_SUPABASE_URL=https://mpbmcgyknbpriwhanait.supabase.co` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...` (see `.env.example`).
2. **Done 2026-11-06.** The repo is linked and migrations `…000001`–`…000009` are applied to the hosted project (named "Roots" in the dashboard). Its old prototype schema was wiped first with `db reset --remote --no-seed`. An empty leftover `person-photos` storage bucket from the prototype remains; the app only uses `avatars`. To apply new migrations later:
   - `npx supabase db push --remote` (Supabase CLI 3.x targets the **local** stack unless you pass `--remote`; the CLI uses your logged-in account, no database password needed)
   - Never run `db reset --remote` again now that real data may exist. The seed/demo user is local-only.
3. Dashboard → Authentication → URL Configuration → add redirect URL `knowthem://**`.
4. For easy testing: Authentication → Providers → Email → turn **Confirm email** off (turn it back on before launch, KT-44).
5. The demo login (`demo@knowthem.app` / `password123`) and the "Use demo account (dev)" button only work against **local** Supabase. On the hosted project, sign up with a real email.

Alternative: run local Supabase on the Mac (`npm run db:start`, needs Docker) and point `.env` at the Mac's **LAN IP** (not 127.0.0.1) so the phone can reach it.

### Build and run

```bash
git pull origin main
npm install
LANG=en_US.UTF-8 npx expo prebuild --platform ios   # re-run whenever native packages change (LANG avoids a CocoaPods encoding crash)
open ios/*.xcworkspace
```

In Xcode: KnowThem target → Signing & Capabilities → Team = the user's Apple ID (free account works for device testing; builds expire after 7 days). Phone: Settings → Privacy & Security → Developer Mode on; after first install, Settings → General → VPN & Device Management → trust the developer. Pick the phone and Run. The debug build loads JS from Metro: if needed run `npx expo start` and keep phone + Mac on the same Wi-Fi. Shortcut: `npx expo run:ios --device`.

Bundle ID is `com.bobbywenman.knowthem` (set in `app.json`). Ask the user before changing it.

**Free Apple account:** personal teams cannot sign the Push Notifications capability that `expo-notifications` adds. After every prebuild, delete the `aps-environment` key from `ios/KnowThem/KnowThem.entitlements` (`/usr/libexec/PlistBuddy -c "Delete :aps-environment" ios/KnowThem/KnowThem.entitlements`). Local reminders still work. Keep the key once a paid account is used.

### Never verified on a real device (test these)

- Contacts import (KT-31): the permission prompt and the Settings path after a denial, iOS 18 limited access ("Share more"), scrolling and selecting with ~500 contacts, Android birthdays, photo import.
- Study mode (KT-22–26, KT-30): the card flip at 60 fps and that the front and back never show together on iOS; Reveal, tap to flip and the rating buttons with VoiceOver; Quit and Done landing back where study started (network, Study tab, New this month, event); a session studied offline (airplane mode) appearing in Study history once back online; swipe back disabled on the flashcards and summary.
- Onboarding (KT-25): a brand-new account lands on it once and never again after Skip or finishing; the slide between steps (and none with Reduce Motion); the keyboard on the network step; adding a person and connecting them, then coming back to the right step; "Start studying" opening the new network's deck and Done returning to Networks; quitting the app mid-onboarding and reopening (it should offer "Continue with" the network).
- Graph view (KT-35): pan/pinch smoothness with ~100 people, double-tap vs single tap, long-press, hop animation, VoiceOver node actions ("Open profile"), names at large Dynamic Type.

- Session restore after a cold app restart (SecureStore chunked storage); token refresh on foreground.
- Keyboard handling on all forms; iOS password/email autofill.
- Native date picker (person form, event form) incl. the Clear action.
- Camera + photo library permission prompts, square crop, HEIC → JPEG, upload from `file://`.
- Notifications: permission prompt appears only when turning on a "Remind me" switch; "Test reminder in 1 minute" fires; tapping opens the person (warm and cold start); turning off/deleting cancels.
- Password reset email link opening the app via `knowthem://reset-password?code=...` (PKCE needs the same device that requested it).
- Modals/action sheets (network create, relationship flow, ConfirmDialog, ActionSheet; iOS modal-to-modal handoff uses a 400 ms delay), pull to refresh, FlashList scrolling, VoiceOver labels, Dynamic Type at large sizes, card/FAB shadows.

## Learnings and gotchas

**Tooling**

- Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6. Check SDK 58 docs, not memory (`AGENTS.md`).
- Add packages with `npx expo install <pkg>`. For dev deps: `npx expo install <pkg> -- --save-dev` (flag after `--`), otherwise they land in `dependencies`.
- TypeScript 6: `baseUrl` is deprecated; `paths` use `./src/*`; `types: ["jest", "node"]` must be explicit.
- React Native Testing Library v14: `await render(...)`; needs the `test-renderer` package.
- `npm run lint` uses `--no-cache`. A stale cache in `.expo/cache/eslint` once hid a real failure. Stale typed routes in `.expo/types` can cause bogus typecheck errors: `rm -rf .expo/types`.
- Jest crash mentioning `react-native-worklets ... loadUnpackersWithCode`: caused by inline style objects inside `.map()` callbacks; extract a small component.
- `Alert.alert` doesn't work on web. Use the shared `ConfirmDialog` / `ActionSheet` components.
- Metro sometimes serves a stale bundle after edits: restart with `npx expo start --clear`.

**Supabase**

- Publishable keys (`sb_publishable_...`) replace the legacy anon key. Client uses PKCE (`src/lib/supabase.ts`).
- Migrations are numbered `20261106000001`…`20261106000009`; the next is `…000010`. Never edit an applied migration; add a new one with RLS and a pgTAP test, then `npm run db:types`.
- `supabase/tests/00_schema_security_test.sql` has a hard-coded allowlist of callable functions: add new RPCs there.
- `npx supabase db reset` sometimes fails with a Docker container error: stop, start and retry.
- PostgREST returns at most 1,000 rows per request (see D-12; affects accounts with >1,000 relationships).
- Every row has `owner_id`; cross-owner links are blocked by composite foreign keys `(owner_id, id)`. The self person (`is_self`) is in every network implicitly (no membership rows), cannot be deleted or archived.

**Code layout** (details in `docs/architecture.md`)

- Screens in `src/app/` are thin; logic in `src/features/<feature>/` (`api.ts` = only place that touches Supabase, `hooks.ts` = TanStack Query, pure helpers with tests, `components/`).
- Test fakes: `jest.setup.ts` mocks `@/lib/supabase` and `expo-notifications`; fakes live in `src/lib/__mocks__/supabase.ts`, `src/test-utils/fakeSupabase.ts` and `src/test-utils/fakePeople.ts`. Parallel branches often conflict in these and in `queryKeys.ts`, `src/app/(app)/_layout.tsx`, `docs/decisions.md` (D-number collisions): resolve by keeping both sides and renumbering decisions.
- Decisions D-1…D-17 are recorded. Key ones: D-1 people in many networks, D-2 "Me" person, D-3 LinkedIn by CSV and no Facebook, D-7 one relationship row per pair, D-10/D-16 reminders scheduled on device.

**Working with parallel agents (cloud session)**

- Running 4–5 agents at once worked well when their files didn't overlap. Downsides: they share one local Supabase (resets knock each other over), worktrees eat disk (~1 GB each), and usage limits stop them mid-task.
- Model choice that worked: Haiku for small, well-specified tickets; Sonnet for most features; Opus for the security-critical schema/RLS work.

## Useful commands

```bash
npm run lint && npm run typecheck && npm test && npm run format:check
npm run db:start | db:stop | db:reset | db:test | db:types
npm run web        # quick look in a browser
npm run ios        # simulator dev build
```
