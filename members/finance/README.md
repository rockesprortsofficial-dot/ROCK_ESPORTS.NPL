# ROCK ESPORTS Financial Management — staging only

This is an opt-in implementation, not a completed production deployment.
It uses the existing official-form Cloudflare Worker, a separate Cloudflare D1
database, and the existing Owner-approved Rules device credential. No new finance
code calls Supabase. The old Finance Login / old financial records remain in place;
they must be reconciled and preserved before the new system replaces them.

## User workflow
- **Owner:** Keep adding, removing, and correcting official members only in the
  existing ROCK ESPORTS FORM and publishing there. Names and row IDs are read
  from that source. Finance never edits the official roster. 28 active slots.
- **Treasurer:** Open the new Finance Login. Explicitly choose monthly rates
  (NPR 250 Nepal / NPR 1,000 overseas) because the signed official form does not
  currently include a reliable residence field. Existing roster IDs and names
  are read-only. The owner may set a verified historical membership start and
  opening balance for migration.
- Open LEVY VERIFICATION to automatically retrieve a page of official Jotform
  submissions. Confirm the matching member, actual payment month/date, amount,
  bank transaction reference, and check the bank/receipt. The verified amount
  alone contributes to income. Different submissions cannot reuse an identical
  bank reference. A single payment record applies to a single levy month;
  multi-month payment allocation requires a separately reviewed extension.
- Edit / void payments or income/expense transactions with retained history.
  Attach expense evidence privately (1 MB image/PDF max). The actual bank may
  use differently formatted transaction identifiers: check exact unique references.
- Preview and explicitly Publish. D1 stores a published snapshot and immutable
  publication archive in the same transaction. Member read endpoint returns only
  the last published snapshot, with no bank references, file links, or internal
  notes. The member tab is directly above LEVY FORM and hidden unless current
  device approval succeeds. Members' device authorization is rechecked on request.
- MEMBER OUT shows inactive people with dates and verified contributions; income
  classification changes, but ledger sums do not. Previous contributions are
  shown as an included subset, not an additional balance. Remove a former member's
  approved device via the existing Owner device approval screen as well (device
  approvals are not tied to official roster row IDs).
- Reports are cash-basis by actual payment date; the levy obligation uses the
  selected levy month. Opening balances are carried forward, not counted as
  new income. PDF uses browser Print / Save as PDF; Excel is SpreadsheetML XML.
- Owner can download private ledger JSON, but a full secure backup requires a D1
  export including the receipts and publication archive. Never share a backup
  publicly. No permanent-delete user interface has been added; reversible voids
  preserve auditability.

## Deployment gates — do not merge before all are satisfied
1. Back up the currently deployed Worker version, official form data, and
   legacy finance report and receipts. The live site must continue to work.
2. Create a separate D1 database on the existing Cloudflare account's Free plan,
   and run schema.sql. Bind it to a **test copy** of the Worker as FINANCE.
   Use a separate test KV namespace and synthetic rows, not live private data.
   Configure a random 32+ character FINANCE_KEY for a dedicated Treasurer login;
   never commit or send the Owner key, Treasurer key, or Jotform API key in chat.
   The new login avoids the old Supabase authentication; the old login remains
   untouched while existing data are reconciled.
3. Run build-worker.mjs to generate a single ES module for Cloudflare Dashboard
   or deploy the three modules with an official Cloudflare deployment tool. Keep
   existing MEMBERS KV binding and OWNER_KEY unchanged in production. The
   finance schema is opt-in, and no finance routes are enabled without FINANCE.
4. In the proper official Jotform account, obtain a **read-access** API key
   (see https://api.jotform.com/docs/). Set JOTFORM_READ_KEY as a Cloudflare secret,
   JOTFORM_FORM_ID to the verified existing form ID, JOTFORM_REGION as needed
   (EU or default), and JOTFORM_FIELDS to verified question IDs for name, amount,
   month and receipt (required) plus date and reference (optional). Validate
   actual answers and receipt file-access behavior without exposing credentials.
   The currently connected Jotform account did not have the existing levy form.
   Private receipt hosts that deny downloading without credentials intentionally
   fail closed, and the treasurer should use the authorized original receipt view.
5. Reconcile all existing financial records and historic membership/payment
   periods before switching the finance view. If using an opening balance, do not
   separately import cash flows included in that balance. Do not infer the amount
   paid by any real person. Any missing historic detailed receipts must be retained
   separately and verified by the Owner. The existing Supabase data have not
   been queried or migrated by this implementation.
6. Set FINANCE_READY=1 only after Owner confirms reconciliation and approval.
   Before then the private member route is disabled and drafts cannot publish.
7. Verify actual backend on an isolated stage, 21 exact names and 28-slot cap,
   access/revocation, live Jotform retrieval and receipt access, two-device draft/
   published separation, former member transfer, report amounts, PDF/Excel, and
   mobile & PC browsers. Verify existing site and original member form unaffected.
8. Deploy the verified Worker including schema/bindings; check with existing
   Owner account and a test approved device; then merge the staged index patch.
   The patch leaves the legacy finance link intact and adds a separate Finance
   Login pending migration. Member tab is immediately above LEVY FORM.
9. Set a periodic private D1 export/backup routine; audit D1 usage and Jotform
   rate limits. D1 data, Worker calls and Jotform API still have their own limits.
   The whole ledger is a CAS-protected JSON row with a 1.75 MB guardrail; plan
   normalized/archive storage if use grows. Publication archives are separate.
   KV's device approval revocations can take time to propagate. Do not claim
   screenshot prevention or instantaneous global revocation.

## Tests
- node tests/finance-cloudflare.test.mjs — SQLite-backed D1 mock, official record,
  role/access, duplicates, bank verification, edit, former archive, published
  isolation, no-store, device reversal, Jotform mock.
- node tests/official-members-worker.test.mjs
- node tests/official-record-worker.test.mjs
- node tests/finance-browser.test.mjs — Playwright browser integration (requires
  a working installed browser or CHROMIUM_PATH); local execution was blocked by
  the missing Chromium binary, so production visual acceptance is outstanding.

This code uses only the existing KV record/approval read, dedicated D1 and the
official Jotform API. No paid services were enabled. Do not activate production
until backend configuration and real data reconciliation are verified.
