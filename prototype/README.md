# INTENDFLASH campus prototype

A working, single-section demo of event registration, organising roles, timetable-based permission requests and teacher-reviewed on-duty attendance. This folder is independent of the older Express/PostgreSQL application. It needs no database, package install or college credentials.

## Run it

Use Node 20 or newer. From the repository root run

```sh
cd prototype
node server.js
```

Open [the local demo](http://127.0.0.1:4178). The optional local server stores changes in the ignored .data directory. To try the static version, open index.html in a modern browser instead. The static version stores data in this browser only. Demo accounts are role simulations. Use sample records only.

For tests run `node --test tests/flows.test.js`. They use no network or real email.

## Try the handover and class lists

1. As Saif, register for CodeSprint ’26. The sample week begins Monday, 21 December 2026 at 8:50 AM IST. Student IDs are fictional.
2. Choose **Switch account → Teacher login → Dr Asha Rao**. In **Coordinator**, use **Request OD** for Saif. Approve his COA permission under **My classes**. Switch to Dr Kiran Das to approve DBMS separately.
3. Return to Dr Asha Rao. Advance **Demo clock** to 9:10 AM and check in Saif in **Coordinator**. Advance to 10:00 AM to inspect the COA attendance preview in **Test outbox**.
4. At 10:10 AM decide COA credit in **My classes**. In **Coordinator** recheck presence for the DBMS period. The DBMS list appears for Dr Kiran Das at 11:00 AM. He can decide credit at 11:10 AM.
5. Try an early exit, a missing recheck or a correction. No-show students cannot get a verified credit. Granting partial credit requires a reason. Faculty remain responsible for OD.
6. Use **Teacher login → Campus Admin** to replace a coordinator, review the activity log or change a teacher for one period. The new coordinator inherits records. The prior coordinator loses event access but retains their own teaching duties.
7. **Student login → Mira Jain → Team view** has a read-only roster. **Demo clock → Reset demo data** restores the sample week and clears the local queue.

To review pending participant registrations, try Design in Motion. Create events with automatic or manual acceptance. Assign organisers by their demo roll number and set duty times independently. Teachers need an assigned open event to publish another one. The admin can always create and assign an event.

## Outlook test inbox

In preview mode, open **Test outbox → Set test inbox** as a teacher or admin. The address stays in your browser. **Open email draft** opens your configured email app for manual review. Set Outlook as your mail app to use it. No messages are automatically sent by default.

For a local test with actual delivery, configure the following process environment variables privately on the computer running Node. Do not place sender credentials in the browser, tracked files or source code.

| Variable | Value |
| --- | --- |
| TEST_OUTLOOK_EMAIL | A single approved test recipient |
| MS_GRAPH_TOKEN | A valid delegated Microsoft Graph access token with Mail.Send permission |
| SEND_TEST_MAIL | Set to yes only when you intend to send test messages |

Restart the local server and use a fresh demo. With live sending enabled, advancing the demo clock queues new start notices, attendance lists and corrections to that single recipient. The server ignores role addresses for delivery. Old previews are never backfilled. Stop the server or disable live sending when finished. HTTP 202 means accepted for processing. See [Microsoft Graph sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0) for the API contract.

The local queue retries rate-limited requests up to three times. It records uncertain outcomes for manual review to avoid duplicate deliveries. Check server logs before retrying. Renew expired tokens outside the app. This is a manual demo clock with opt-in local delivery, not an unattended scheduler.

## Boundaries

This is a prototype for one trusted tester. Roles are selectable without passwords. The local server binds only to loopback. The static preview is browser-local and has no secrets or email API. The timetable uses sample teachers and one class. The college must confirm its OD rules before use. Production would need authenticated identities, server-side record isolation, validated rosters, a real calendar, background jobs and institutional mail consent. There is no real attendance-system writeback, OCR or letter upload.
