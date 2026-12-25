# MITS pilot checklist

This is an independent student project. No institutional endorsement, approval, integration or attendance entitlement is implied. Use a single fictional section and a general event such as a workshop. No scanned letters or OCR.

## What the public documents support

| Campus evidence | Design consequence |
| --- | --- |
| The [2023–24 AQAR, page 21](https://mits.ac.in/assets/pdf/iqac/AQAR%202023-24.pdf#page=21) describes IMS handling timetables, sections, attendance and substitutions. | Ask IT which system is authoritative today and whether a read-only export exists. Keep official entry with the existing college process. |
| [B.Tech R25 regulations](https://mits.ac.in/academic-regulations), sections 4.1 and 7.3, give the general 75% semester aggregate criterion and include compulsory certification attendance. | Confirm the applicable regulation and the person responsible for certification periods. The pilot makes no examination eligibility calculation. |
| [Academic calendars](https://mits.ac.in/academic-calenders) list a separate 2026–27 second-year B.Tech schedule. | Check teaching dates, exams, holidays, replacement working days and schedule changes with the department before publication. |
| The [clubs page](https://mits.ac.in/studentclubs) lists faculty advisers and student coordinators. | Use separate privileges for faculty and student helpers. Confirm the minimum roster fields that student helpers may see. |

The reviewed documents do not establish a public attendance API, automatic OD for participants, a minimum event duration or who grants final OD. The last-ten-minutes notice and teacher confirmation are proposed project rules. Ask the department whether it requires an HOD or other signatory, when attendance locks and how appeals work.

## Prepare a test section

Copy [campus.example.json](campus.example.json) outside the repository. The import accepts an initial configuration through `node manage.js init /private/path/synthetic.json`. It does not update a running database. Keep records fictional.

| Field | Format and person who checks it |
| --- | --- |
| section | One section label, up to 18 characters. The department verifies the semester and cohort separately. |
| accounts | Unique 2–32 character uppercase IDs with digits, underscores or hyphens, starting with a letter or digit. Include display name and role student, teacher or admin. Only designated teachers get publisher set to true. |
| weekly | Each row contains weekday number with Sunday as 0, subject, start and end in 24-hour IST, and teacher ID or null. Periods must be longer than ten minutes and cannot overlap within a day. |
| holidays | ISO dates such as 2026-12-25 only when the department confirms no classes. The sample ships empty. |
| exceptions | An admin changes the teacher or cancels one scheduled period on a specific date. Replacement working days and extra periods need a schedule extension before operational use. |

Null owner means no automatic routing. Check library, mentor, holistic, certification and lab assignments individually. A substitute must be provisioned in advance. A previously issued email cannot be recalled. Notify the previous teacher through the approved process if instructions change.

## Conditions for a supervised test

1. A faculty sponsor signs off the event types, permission authority, volunteer shift limits, list deadline, late entries, partial visits, no-shows, rechecks, corrections and appeals. Resolve any difference between taking attendance ten minutes before the end and confirming OD after the period.
2. IT verifies an approved private host, an operator, HTTPS, trusted clock, limited test access, a recovery owner and a restore rehearsal. Confirm data retention, privacy notice, export rights and deletion. Use a separate synthetic environment before allowing real data.
3. Test one participant, a no-show, a volunteer and a read-only observer with two teachers across two adjacent periods. Change the second teacher, check the former teacher loses class access, restart before the list and reconcile the saved results. Check a class without an owner never falls back to an arbitrary recipient.
4. In parallel with the ordinary attendance process, compare every roll and period. Require zero wrong recipients, duplicate unchanged lists or grants without evidence. Stop if a permission is wrong or uncertain. Preserve the manual record, isolate the service and reconcile before resuming.

## Before expanding beyond the pilot

Replace local accounts with college-approved identity, stronger admin controls and account lifecycle management. Add section membership by term, timetable versions and school-calendar exceptions. Model multiple lab instructors explicitly. Require a reviewed correction path after finalisation. Confirm identity and least-privilege rules for student viewers and CSV exports.

For multiple sections, move to a transactional database such as PostgreSQL with separate users, memberships, events, assignments, registrations, periods, approvals, marks, decisions, audit and outbox tables. Enforce uniqueness for each event and student and for each period, registration and decision. Use a job key per period, recipient, notice kind and version. Store a separate delivery record and an immutable correction trail. Use authenticated links in production emails to limit disclosure.

Load-test the expected registration burst and class-change traffic. Measure notification delay and verify retries with a controlled provider. Demonstrate recovery from host and database failure. Budget separately for the VM, DNS, encrypted storage, off-host backups, monitoring and Microsoft administration. Seek campus resources before purchasing anything.

