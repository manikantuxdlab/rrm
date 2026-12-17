# Superintendent rollout

## Scope

RRM_APP provisions the role in Users. RRM_Dashboard uses the existing field login. The supervisor works across crews on assigned sites in one company. A contact named on a jobsite does not receive login permissions.

The field route list is in RRM_Dashboard/src/supervisorAccess.ts. Customer COI requests, meeting scheduling, loss control, referrals, administrative tools and company management remain unavailable. Certificate screens show expiry only. Crew selection is session-specific. Hazard notes append without closing the case. Only the office can close it.

## Verification before deployment

1. Use an isolated staging database and controlled mail recipients. Sign-up and reporting can initiate real messages. Confirm the staging URL in the invitation and check actual recipient routing before inviting anyone.
2. Take a database snapshot and review the existing policies, grants, auth trigger and profile role constraints. Check that the administration and field apps use the same database. The migration expects the existing profiles, companies, jobsites, workers and submissions tables. Install optional module schemas first. Ensure company names match exactly and are unique. The role uses stable jobsite IDs and validates the company ID against its name because the current jobsite schema stores company names.
3. Apply superintendent.sql once in staging. This is a transactional migration. It replaces handle_new_user, changes the permitted roles, restricts profile privilege changes to administrators, revokes anonymous access on listed business tables and adds restrictive supervisor policies. New auth users start as foreman. The admin session must then successfully save the authorized profile. If that write fails, inspect the auth account before trying another invite. Do not reapply older schema bootstraps after this migration.
4. Deploy both builds to staging. In Users, select Superintendent and a company. Choose sites A1 and A2. Save, reopen and confirm both. Test an unassigned A3 and another company's B1. Test account deactivation and reassignment while a report is pending. Check that previously valid access is removed and outstanding work cannot be uploaded to a revoked site.
5. Verify an assigned worker roster, attendance, safety forms, test equipment request, near-miss note, profile, support and certificate status. Verify cross-site records, direct file links and storage bucket policies separately. Database row policies do not control public file URLs. Retest existing foreman, boss, admin and signup flows. Existing broad database policies for older roles need their own tenant-isolation review.
6. Test a real phone while signed in. Save a draft and submit another form offline. Reconnect on that site and confirm the draft stays private and the submitted record is stored once. Reopening offline from a completely closed browser and reliable email delivery after retry are not certified. Confirm notification delivery independently.
7. Release only after staging approval. If rollout fails, disable supervisor accounts, revoke sessions, preserve submissions and restore the reviewed schema and app revisions together.

## Repeat local checks

Run npm run build in each repository. With RRM_Dashboard checked out beside RRM_APP, run these PowerShell commands from RRM_APP to test a disposable in-memory database without real recipients or credentials.

~~~powershell
$testDir = Join-Path $env:TEMP 'rrm-super-dbtest'
npm.cmd install --prefix $testDir --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3
Copy-Item supabase/superintendent.test.mjs (Join-Path $testDir 'test.mjs')
node (Join-Path $testDir 'test.mjs')
~~~

The test uses selected table definitions from the field schema, minimal fixtures for ancillary tables and simulated authenticated users. It checks route handling, cross-company and same-company denial, crew projection, read-only records, note submission, role escalation denial, support and revoked access. It does not contact Supabase or run the browser.

