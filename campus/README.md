# INTENDFLASH • Netlify campus pilot

This single-section pilot handles event registration, staff assignments, volunteers, read-only student coordinators and per-period academic permission. It uses Netlify Functions and Netlify Database (PostgreSQL) for the hosted site. The optional loopback demo uses a separate SQLite database on the presenter’s laptop. No third-party sign-in, sample accounts, outbound email or changes to a college register are enabled.

## Present locally

Use Node.js 24. From this folder run `node local.mjs` and open the loopback address shown in the terminal. Use ID `ADMIN` and the temporary key printed there. Keep the terminal private and minimise it before sharing the screen. Press Ctrl+C to stop. Each restart issues a fresh local admin key. Section data stays in `.local/campus.sqlite`. Back up that directory only after stopping the server. The local app does not sync with the hosted pilot.

## Run a rehearsal

1. Use fictional records only. Name your section. In People add a teacher and a student, then select Issue key for each. Give each key only to the right person. Replacement invalidates that person’s existing sessions.
2. Add a class longer than ten minutes in Timetable. Create an overlapping event with OD enabled. Allow enough time for registration before the start.
3. In separate browser profiles sign in as student and teacher. The student registers, the event coordinator requests permission, and the assigned teacher reviews it.
4. The coordinator checks the student in during the event and rechecks during each affected period. The assigned teacher receives an in-app permission summary at the start and the attendance list ten minutes before the end. Check partial visits and missing rechecks. Final OD is decided after class.
5. Notifications refresh every 15 seconds while visible. Reload after returning to a tab for a fresh view. Sign out when finished.

## Production setup

Use a project in your Netlify team that supports Netlify Database. Use Node 24, install the locked dependencies with `npm ci` and run `npm run build`. The build publishes only `public`. The Function handles `/api/*`. Deploy the migration in `netlify/database/migrations` through Netlify. Do not reset or replace an existing database.

The function needs the production secret `INTENDFLASH_ADMIN_HASH`. It is the lowercase SHA-256 digest of a randomly generated 32-byte access key encoded as base64url without padding. Generate the key in a trusted password manager or locally using the setup page. Save the private key in your password manager. The public ID consists of IF- followed by the digest. Only the digest after IF- goes in the secret value. Set it through Netlify’s secret mechanism. No key belongs in the source, URL, screenshots or shared logs. A one-time authorised handover may bind a new public ID in Postgres, revoking the setup login and previous sessions. Retain the configured secret on future builds. Never point a public preview or untrusted build at production data.

Check that the public health endpoint returns JSON with ok set to true and the signed-out view returns HTTP 401. Then verify the administrator login, permissions, and a sign-out. Use a private project with a controlled audience for real pilots. The login page itself is publicly accessible. New users receive no automatic access.

## Data and limitations

The database stores one versioned JSONB record for one section. Six database objects provide the section and reporting views for members, events, registrations, notices and activity. Writes check the previous revision before saving. This is designed for a small demonstration. A full rollout needs approval from the institution, account recovery and SSO, controlled backups and restore tests, record retention rules, a load test, and a more granular storage model. Review credit usage in Netlify before presenting.

## Verification

Run `node --test test/workflow.test.mjs` under Node 24. For the PostgreSQL integration check, set PGLITE_ENTRY to the absolute module URL of a locally installed @electric-sql/pglite entry point. It runs the migration against an isolated in-memory Postgres engine. No tests use the deployed database.
