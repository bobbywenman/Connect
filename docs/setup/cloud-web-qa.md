# Cloud web smoke test

Use this runbook to resume KnowThem web QA from a fresh cloud checkout. It covers a temporary test build, not an App Store release or a deployment. Keep KnowThem Expo-only for now; a Vercel deployment is not required for development.

## Start from a clean checkout

1. Check out the branch you intend to test and record `git rev-parse --short HEAD`. Use the Node version in `.nvmrc` (22 when written).
2. Run `npm ci`. If the cloud home directory is read-only or npm cannot write its cache, retry with `npm ci --cache /tmp/knowthem-npm-cache --no-audit --no-fund`. Keep the lockfile and integrity checks intact.
3. For the hosted test backend documented in [Supabase setup](supabase.md), put `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in an ignored `.env.local` or supply them to the process. Use only the project’s publishable key. Retrieve it from the connected Supabase project or its dashboard. Never use or commit a service-role key, password, session token, or test-account credentials. Verify `git check-ignore .env.local` before committing.
4. Restart Expo after changing those values. Expo puts the public configuration into the web bundle at build time.

## Verify the backend separately

- With the publishable key in the `apikey` header, check `GET /auth/v1/health` on the configured project. For the database, a read-only `select 1` via the Supabase connection is enough to distinguish an awake database from a timeout. For the app API, a request to `GET /rest/v1/networks?select=id&limit=0` without a user session should be denied. This is expected and does not test signed-in access.
- If both Auth and database time out, check project-specific health, not just the top-level active status. On December 19, 2026 the project was hibernating under a healthy overview. A normal supported read woke it. Afterward Auth returned 200 and the database answered SQL. Recheck once after a short pause before treating the timeout as an app bug. Do not restart, migrate, or change permissions just to run a smoke test.
- Running `npm run db:start` locally requires Docker. Do not point the build at `127.0.0.1:54321` unless a local Supabase stack is actually listening there. The seeded demo login in the setup guide is for that local stack only.

## Build and open the app

- Start the web app with `npm run web -- --port 8081`. First check that the server returns the app HTML from its own execution environment, then open the preview URL through the supported preview route or a browser on the same machine. The cloud browser may have a different loopback interface: a 404 or connection refusal there even while Expo serves HTML locally means the browser could not reach the preview, not that sign-in was tested. Use a reachable private test preview or a supported same-machine browser, rather than guessing URLs or publishing the app.
- In the December 19 cloud session, the terminal served the build, but the separate browser could not reach it, including a loopback-only static server. Changing ports did not solve the problem. The next Expo-only route is to run Expo and open it on the same Mac, or use a supported private port forward. For native setup, see [Phone testing in the development handoff](../handoff.md#phone-testing-the-developers-main-ask). Do not treat a compiled bundle or an Auth health response as a successful login.
- To verify compilation independently, run `npx --no-install expo export --platform web --output-dir /tmp/knowthem-web-export`. A successful export does not prove that Auth, sign-in, or navigation work in a browser.

## Signed-in checklist

Use a dedicated hosted test account signed in securely. Keep test records fictional and do not use personal contacts. Record each observed result separately from automated test results.

1. Sign in and open Networks. On a fresh account, exercise onboarding or its Skip route. Check that relaunch keeps the expected session.
2. Create a test network and three fictional people. Give at least one person enough data for a flashcard and add one relationship. Check global Search and open a person result.
3. Create a test event with two of the three people. Start an event study deck and confirm it excludes the third. Flip and rate a card, then verify the result in Study history.
4. Confirm the new navigation only after its changes land. The original baseline has five tabs. The two-tab change is tracked in #53 and the first-run Study threshold in #54. Test iPhone separately, including any connectivity or offline behavior.

December 19 baseline (`0429e4a`): web export, TypeScript, and 999 automated tests passed. Hosted Auth and read-only database checks passed after wake-up. Browser reachability and a signed-in session remained unverified.
