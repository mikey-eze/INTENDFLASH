# INTENDFLASH · shared server pilot

One section can rehearse an event from publication through on-duty (OD) review. The server stores registrations and check-ins and creates each period's notices even when every browser is closed. The interface refreshes visible tabs every four seconds. All times use Indian Standard Time.

Use fictional data only. The sample is illustrative. Faculty assignments, the holiday list and approval rules need independent validation. No college system is connected. Outbound mail defaults to off.

## Run on your laptop

Install Node.js 24. This folder has no external package dependencies. From a new directory run the following in a terminal.

```sh
git clone --single-branch --branch pilot/realtime-server https://github.com/mikey-eze/INTENDFLASH.git
cd INTENDFLASH/pilot
node --version
node manage.js init
node server.js
```

Open [the local pilot](http://127.0.0.1:4180). Use the exact address. Stop with Ctrl+C. Later, only run `node server.js` in this folder. Use the files in this folder independently of the older root server, Render configuration and the browser-only demo.

The first run creates nine random, individual passwords in `.data/first-login.private.json`. Keep this file private. Give each tester only their own credentials through a protected channel, then remove the file. There is no self-service registration for accounts. Use separate browser profiles for separate roles. Tabs in the same browser profile share a session.

| Portal | Demo ID | What to try |
| --- | --- | --- |
| Teacher | ADMIN | Give or remove publishing rights, change an event coordinator, substitute a teacher, cancel a period, inspect activity and the outbox. |
| Teacher | FAC02 | Publish an event, accept applicants if manual review is enabled, add helpers by roll, request OD, check people in and out and correct marks. |
| Teacher | FAC01, FAC03 | Open My classes, select the event date and review requests for assigned periods. |
| Student | DEMO101 to DEMO105 | Register or withdraw, view personal requests and decisions, or view an assigned team's roster. |

## A rehearsal you can repeat

1. As FAC02 publish a workshop for a future Monday from 09:10 to 11:10. Set a deadline before the start and allow OD. These controls also support non-OD events.
2. As DEMO101 and DEMO102 register before the deadline. In Coordinator, FAC02 can see the applicants. Add DEMO103 as a volunteer and DEMO104 as a student coordinator with explicit duty hours. The student coordinator gets read-only Team view without CSV, detailed marks, approvals or editing. End duty revokes the assignment.
3. Request OD individually for accepted participants and organisers who need it. FAC01 handles COA and FAC02 handles DBMS in the sample. Review before each class ends. A substitute needs to approve again. A date change requires fresh requests.
4. At 09:10 the first teacher receives a permission summary. Check in DEMO101 and leave DEMO102 unmarked. At 10:00 the teacher's list should show the first student only. Marking an early exit updates the list. At 10:10 the next teacher receives a separate permission summary. Recheck the student for that period. Its attendance list is due at 11:00.
5. After each class the teacher can decide OD. Partial grants require a reason. An absent or unverified student cannot receive credit. Correcting a mark requires a reason and reopens affected decisions. Finalise only after reviewing evidence and all duties have ended. A closed roster is locked.
6. As ADMIN, change the event owner. Access to that roster moves on the next request. A teacher can still review their own assigned classes. Removing publishing rights alone only prevents new events.

## Test without waiting for Monday

```sh
node --test
node rehearse.js
```

The second command runs one isolated event against the real clock on loopback port 18347. It takes roughly four minutes. Run away from midnight IST. It compresses the period to 11 minutes so the list is due one minute after the first alert. It checks the database before opening the teacher dashboard, restarts the HTTP server and reconnects the database between the two notices. It never calls an external email service. The process removes its own temporary fixture when done.

See the [recorded run](evidence/rehearsal.jsonl), [automated test results](evidence/test-results.txt), [server runbook](deploy/README.md) and [campus checklist](PILOT.md). JSON log envelope timestamps are UTC. The simulated periods in the messages use IST.

## Boundaries

- One always-on Node process and a local SQLite volume. Sessions, password hashes, mail jobs and the versioned section state persist across restarts. Role checks run on the server. Separate devices need a shared, approved HTTPS host.
- Student accounts only see their own academic details. An assigned student coordinator sees names, IDs, roles, shift times and registration status on that event. Agree on that disclosure before using real records. Existing downloads cannot be recalled.
- The dashboard includes in-app notifications. Only class-start and attendance digests enter the email queue. Off mode creates previews. Test mode routes all new digests and corrections to **one** approved test mailbox. No live faculty directory, mobile push, native app, institutional SSO, HOD escalation or IMS attendance update is enabled.
- One class owner per period and a fixed weekly timetable with date-specific cancellations and substitutions. Single-day events and duty windows only. A lab with multiple faculty needs an agreed lead or an updated data model. The sample has no term boundary. Finish configuring calendar dates before any supervised trial.
- A seat limit is an event rule, not a tested server capacity. The section is saved as one JSON record with a revision check. Concurrent registrations recheck time, capacity and clashes inside the transaction. Other stale submissions require a refresh. Rework the schema and measure peak load before adding sections.

