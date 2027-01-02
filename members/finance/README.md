# ROCK ESPORTS Financial Management — staging only

This is an opt-in implementation, not a completed production deployment.
It uses the existing official-form Cloudflare Worker, a separate Cloudflare D1
database, and the existing Owner-approved Rules device credential. No new finance
code calls Supabase. The old Finance Login / old financial records remain accessible through the existing legacy route; they must be reconciled and preserved before the new system replaces them. The staged index uses the original visible FINANCE MANAGEMENT SYSTEM menu label, with no separate new-login tab.

## User workflow
- **Owner:** Keep adding, removing, and correcting official members only in the
  existing ROCK ESPORTS FORM and publishing there. Names and row IDs are read
  from that source. Finance never edits the official roster. 28 active slots.
- **Treasurer:** Open the original FINANCE MANAGEMENT SYSTEM menu and sign in with the existing Meeting Room name, four-digit ID, and password. Owner configures those same credentials once via the Cloudflare-protected setup, without sharing them in chat. Explicitly choose monthly rates
  (NPR 250 Nepal / NPR 1,000 overseas) because the signed official form does not
  currently include a reliable residence field. Existing roster IDs and names
  are read-only. The owner may set a verified historical membership start and
  opening balance for migration.
- Open LEVY VERIFICATION to automatically retrieve a page of the existing Levy View service's official Jotform webhook records, without issuing a new Supabase permission ticket. The original LEVY VIEW remains accessible in the control panel. Confirm the matching member, actual payment month/date, amount,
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
   Configure a random 32+ character FINANCE_LOGIN_PEPPER secret; the Owner then securely enters the existing Treasurer Meeting Room name, four-digit ID and password in the Owner-only setup. The server stores a peppered proof, not plaintext credentials, and uses short-lived revocable sessions and rate limiting. Never send keys or passwords in chat. The old Meeting Room login and legacy finance route remain untouched.
3. Run build-worker.mjs to generate a single ES module for Cloudflare Dashboard
   or deploy the three modules with an official Cloudflare deployment tool. Keep
   existing MEMBERS KV binding and OWNER_KEY unchanged in production. The
   finance schema is opt-in, and no finance routes are enabled without FINANCE.
4. Reuse the existing owned ROCK ESPORTS Levy Access Service:
   https://rock-esports-levy-access.royalbull19.chatgpt.site
   The current service already stores the official form's webhook data in its
   D1 database and serves the original Levy View using short-lived Supabase
   permission tickets. A separate staged server-to-server read-only endpoint
   (/api/finance/levy and /api/finance/levy/submission) lets the new finance
   Worker read the same stored rows without a Supabase call. Configure the same
   randomly generated 64-hex FINANCE_RELAY_KEY secret in both services; do not
   expose it to client code or chat. Verify the bridge with authorized test
   data before deployment. The actual existing field IDs are name 2,
   levy month 4, amount paid 6, bank date 7, reference 9, receipt metadata 10.
   No new Jotform form, second account, or extra read API key is needed. The
   current Levy View intentionally does not expose original protected receipt
   uploads; that rule remains unchanged. Treasurer must check the authorized
   original record and bank before ticking verification.
5. Reconcile all existing financial records and historic membership/payment
   periods before switching the finance view. If using an opening balance, do not
   separately import cash flows included in that balance. Do not infer the amount
   paid by any real person. Any missing historic detailed receipts must be retained
   separately and verified by the Owner. The existing Supabase data have not
   been queried or migrated by this implementation.
6. Set FINANCE_READY=1 only after Owner confirms reconciliation and approval.
   Before then the private member route is disabled and drafts cannot publish.
7. Verify actual backend on an isolated stage, 21 exact names and 28-slot cap,
   access/revocation, live existing LEVY VIEW retrieval and its existing receipt restrictions, two-device draft/
   published separation, former member transfer, report amounts, PDF/Excel, and
   mobile & PC browsers. Verify existing site and original member form unaffected.
8. Deploy the verified Worker including schema/bindings; check with existing
   Owner account and a test approved device; then merge the staged index patch.
   The patch retains the original FINANCE MANAGEMENT SYSTEM menu label as the sole finance control entrance and uses the original Meeting Room login fields. The legacy #finance-management route and existing Levy View remain accessible via the new control's Existing LEVY VIEW link. Member tab is immediately above LEVY FORM.
9. Set a periodic private D1 export/backup routine; audit D1 usage and Jotform
   rate limits. D1 data, Worker calls and Jotform API still have their own limits.
   The whole ledger is a CAS-protected JSON row with a 1.75 MB guardrail; plan
   normalized/archive storage if use grows. Publication archives are separate.
   KV's device approval revocations can take time to propagate. Do not claim
   screenshot prevention or instantaneous global revocation.

## Tests
- node tests/finance-cloudflare.test.mjs — SQLite-backed D1 mock, official record,
  role/access, duplicates, bank verification, edit, former archive, published
  isolation, no-store, device reversal, existing Levy Access Service mock, login lockout and logout.
- node tests/official-members-worker.test.mjs
- node tests/official-record-worker.test.mjs
- node tests/finance-browser.test.mjs — Playwright browser integration (requires
  a working installed browser or CHROMIUM_PATH); local execution was blocked by
  the missing Chromium binary, so production visual acceptance is outstanding.

This code uses only the existing KV record/approval read, dedicated D1 and the existing private Jotform webhook relay. No paid services were enabled. Do not activate production
until backend configuration and real data reconciliation are verified.
