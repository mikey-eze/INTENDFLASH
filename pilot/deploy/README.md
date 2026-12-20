# Private server rehearsal

## Recommended starting point

Use a dedicated, patched Linux VM with systemd, accurate network time, one persistent encrypted local disk, a campus-approved hostname and a restricted network. An initial lab estimate is 2 vCPU, 2 GiB RAM and 20 GiB disk. Measure CPU, memory, response time, backup size and time drift under the planned peak before sizing the real service. The pilot limits concurrent password checks to two to bound memory. A burst can receive HTTP 429.

Run one Node.js 24 process under a dedicated account. Caddy terminates HTTPS and forwards to loopback. Put the VM on the campus network or behind an approved VPN. Keep port 4180 inaccessible from other machines. Restrict administration to intended operators. A sleeping host, shared filesystem, extra replicas or a static-only host would break important assumptions of this design. A home Linux machine is suitable for a fictional rehearsal only.

## Provision on a fresh lab VM

Have the operator install git, Node.js 24, curl and Caddy from trusted distribution channels, enable clock synchronisation and configure the firewall. Start with a dedicated VM. Review the commit and pin the checkout before running it. Adapt paths if Node is installed elsewhere, including PATH in the backup service. These examples assume a Debian-style host, root-owned code and /usr/bin/node.

```sh
node --version
command -v node
timedatectl status
sudo git clone --branch pilot/realtime-server --single-branch https://github.com/mikey-eze/INTENDFLASH.git /opt/intendflash
cd /opt/intendflash/pilot
sudo git rev-parse HEAD
node --test
sudo useradd --system --user-group --home-dir /var/lib/intendflash --shell /usr/sbin/nologin intendflash
sudo install -d -m 0700 -o intendflash -g intendflash /var/lib/intendflash /var/backups/intendflash
sudo install -d -m 0700 /etc/intendflash
sudo install -m 0600 deploy/pilot.env.example /etc/intendflash/pilot.env
sudoedit /etc/intendflash/pilot.env
```

Set PUBLIC_ORIGIN to the exact HTTPS origin, without a path or trailing slash. Keep MAIL_MODE=off and bind to 127.0.0.1. TRUST_CADDY=yes assumes a dedicated host with exactly one trusted local proxy which controls the client IP header. Leave it unset for direct local testing. Run the next init command only once. To use an institutionally reviewed synthetic configuration, append its private absolute path to the init command. The service user must be able to read that file.

```sh
sudo -u intendflash env DATA_DIR=/var/lib/intendflash /usr/bin/node manage.js init
sudo install -m 0644 deploy/intendflash*.service deploy/intendflash-backup.timer /etc/systemd/system/
sudo systemd-analyze verify /etc/systemd/system/intendflash*.service /etc/systemd/system/intendflash-backup.timer
sudo systemctl daemon-reload
sudo systemctl enable --now intendflash.service
curl --fail --silent --show-error http://127.0.0.1:4180/healthz
sudo systemctl start intendflash-backup.service
sudo systemctl status intendflash-backup.service --no-pager
sudo systemctl enable --now intendflash-backup.timer
```

Distribute each generated login privately. Remove the first-login file after transfer. Use an encrypted volume, a separate encrypted off-host backup destination and a reviewed retention policy. The supplied timer produces hourly local snapshots and does not prune or replicate them. Set up rotation, a disk alarm and off-host copies before leaving the timer unattended.

## HTTPS and probes

Merge the example site block in [Caddyfile](Caddyfile) into the VM's Caddy configuration. Update the hostname to exactly match PUBLIC_ORIGIN. Preserve existing sites. For internal-only DNS, coordinate a trusted certificate with IT or use a supported DNS challenge. For public ACME validation ensure DNS and the relevant validation ports are reachable in accordance with campus policy. Keep the application restricted to approved testers.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
sudo systemctl is-active intendflash.service
sudo systemctl list-timers intendflash-backup.timer
```

On an approved client, check the HTTPS certificate, /healthz and the sign-in page. Verify an unauthenticated GET to /api/view returns 401. Log in with a synthetic account and verify the session cookie is Secure, HttpOnly and SameSite=Strict. Confirm port 4180 is private. Restart the service outside a test window and verify the same records persist.

Monitor /healthz every 30 seconds and alert after two failures. It reports the server clock loop and database read, not message delivery. Also monitor clock drift, free disk, failed backups, restarts, the age of the latest off-host copy and failed, held or uncertain outbox rows. Sample operational targets are detection within one minute and recovery within 30 minutes. The hourly snapshot leaves up to an hour of data at risk under normal conditions. Keep a manual fallback during events.

## Mail stays off until a separate test is approved

The in-app inbox works without credentials. The preview queue never gets sent later. The only external mode is test. Only use fictional students, an isolated database and an explicitly approved recipient and time window. Updated digests may send extra messages if evidence changes.

1. Ask Microsoft 365 administrators for an approved application and dedicated test mailbox. Restrict send rights to the sandbox sender through Exchange application RBAC. Verify the scope with an allowed mailbox and a denied mailbox. Check for any wider grants that would bypass that scope.
2. Set GRAPH_TENANT_ID, GRAPH_CLIENT_ID, GRAPH_CLIENT_SECRET, GRAPH_SENDER and TEST_RECIPIENT in the protected service configuration. Use one address. Keep secrets out of source, logs, scripts, chat and screenshots. Set MAIL_MODE=test only for that rehearsal and restart. Prefer a managed identity or certificate for future production.
3. Inspect Activity, Sent Items, the destination inbox and any bounce or quarantine report. Graph HTTP 202 means accepted for processing. Confirm actual receipt separately. A rate limit schedules a bounded retry. An ambiguous send stops for manual review. Changing the configured recipient or disabling mail holds waiting jobs. Never retry an uncertain message blindly.
4. Return MAIL_MODE to off, restart, verify the dashboard displays previews and revoke temporary access. No bulk mail or live teacher-directory mode exists.

## Accounts, recovery and rollback

Run these from /opt/intendflash/pilot as the service user with DATA_DIR set to /var/lib/intendflash. Use the correct account ID. Both account operations end that user's sessions. Reassign duties and classes before disabling an account.

| Operation | Command |
| --- | --- |
| Disable a login | `node manage.js disable DEMO105` |
| Reset and re-enable one login | `node manage.js reset DEMO105` |
| Check database integrity | `node manage.js verify` |
| Create a new verified local snapshot | `sh deploy/snapshot.sh` |
| Invalidate sessions and hold pending mail | `node manage.js invalidate` |

Reset writes a private replacement file in DATA_DIR. Transfer once and remove it. The app does not provision users from a changed JSON file after initialisation.

During an outage, coordinators record roll, event, in/out times and verifier on the approved fallback sheet. The teacher uses the existing college process. After recovery, compare both records and document discrepancies. No automated backdating or automatic OD. A restart within a period generates the current notice when due and skips obsolete windows.

1. Stop the timer, wait for any active backup to finish and stop the application. Set MAIL_MODE=off. Preserve the whole old data directory, including SQLite WAL and SHM files, for recovery.
2. Create a fresh private directory owned by the service user. Copy one known-good snapshot there as campus.sqlite with mode 0600. Never combine it with an old WAL or SHM. Use the corresponding reviewed code version.
3. With DATA_DIR pointing to the fresh directory run verify, invalidate and verify again. Review access changes since the snapshot and reapply account removals, rotations and reassignments before access resumes.
4. Switch the verified directory into place while the service is stopped. Restore ownership and permissions. Restart with mail off, check the clock, roster and decisions, then reconcile missing shifts. Test a new backup before restarting the timer. Roll back the code and matching data together if verification fails.

## Reference documentation

- [Microsoft Graph sendMail and response semantics](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0)
- [App-only authentication](https://learn.microsoft.com/en-us/graph/auth-v2-service) and [Exchange application RBAC](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac)
- [SQLite deployment guidance](https://www.sqlite.org/whentouse.html) and [Caddy HTTPS requirements](https://caddyserver.com/docs/automatic-https)
- [OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

The local tests cover the application and restore operations. The unit files were syntax-checked against the test environment's Node path. The VM, network, TLS and live Microsoft configuration still need a supervised staging trial.

