# ROCK ESPORTS — Official Members 3D
Staged feature. Do not merge while `config.js` is empty.

## Integration
The only modifications to the existing website index are:
- a new independent custom element immediately **after the top header and before the existing scrolling ROCK ESPORTS ticker**;
- link in the existing Admin/Edit tabs to the new separate owner page.
No existing ticker, seasonal banner, service worker, roster, login, or backend logic changed.
The public banner remains hidden until a valid, nonempty roster is loaded.

## Deploy dedicated Cloudflare Free resources
1. Sign in to the existing Cloudflare account. Create a **new** Worker for Official Members; do not edit the Messenger Worker or its resources.
2. Create a **new** KV namespace for official member information and bind it as `MEMBERS`.
3. Deploy `worker.mjs` as module Worker. Set a randomly generated, >=32-character high-entropy secret named `OWNER_KEY` (Cloudflare secret, not regular variable).
   **Do not commit, email, or paste the secret in GitHub, client code, or the chat.** Owner stores the key securely.
4. Confirm /health returns ok, test unauthenticated /api/admin returns 401, public /api/members is empty, and authenticated admin reads/writes work.
5. Replace the empty API setting in `config.js` with the actual verified Worker origin (no trailing slash). It will accept the authorized GitHub Pages origin only.
6. Test the branch via a staging host with matching CORS or an approved test deployment before merging. Owner approval is required before main is updated.
7. Owner opens Admin / Edit → OFFICIAL MEMBERS 3D → OPEN MEMBER MANAGEMENT and enters the separate key. Add members, upload/auto-remove backgrounds, adjust crop, then Save & Publish.
8. Only publish real photos and accurate member details with appropriate permission. Reference portrait and old sample UID/date are **not** verified member data and must not be published as authentic.

## Storage and limits
- Data and compressed portraits in dedicated KV keys, no Supabase calls.
- Up to 250 members per roster, each photo maximum 240 KB; browser compresses before upload.
- Owner key is held only in page memory and never included in JSON backup.
- Public endpoint excludes hidden members. Hidden/unpublished photo access is rejected unless authenticated.
- Already-public images may remain in browser/CDN caches up to the public cache duration; hiding cannot recall earlier downloads.
- KV is eventually consistent; public roster cache is 60 seconds, portrait cache 300 seconds. Allow for propagation after publish.
- Owner editor's revision check catches most stale writes; KV isn't a strong transactional lock. Use one editing session at a time.
- Old content-addressed portrait keys remain in KV for recovery; authorized cleanup can be planned as storage grows. Do not delete without a verified backup.
- Browser AI uses the existing isolated MediaPipe cutout page. No face image is sent to a segmentation API; first use downloads model/runtime from the CDN. Browser/phone memory and network can cause failure; original is preserved and transparent PNG is accepted.
- LED, member transitions and continuous full-word 3D rotation are CSS+JS, with reduced-motion support.
- Existing main website may continue to make its pre-existing requests. This feature makes **zero** Supabase requests; no independent claim about other site features.

## Verification
`node tests/official-members-worker.test.mjs` tests with in-memory KV: authentication, CORS, private/public portrait access, hidden filtering, simple conflict detection, removal. Frontend requires real browser review; local Chromium executable was unavailable during development. 


## About & Rules (staged extension)
The separate About/Rules owner page at `members/about-admin.html` uses the same
`OWNER_KEY` and KV namespace, but the independent key `about-rules-v1`.
Public GET `/api/about` is cached for 60 seconds; only authenticated
GET/PUT `/api/admin/about` can read or publish through the editor.
The new public section is within About, below the existing introduction and
vision card. Blank profile fields leave the original website content intact;
publishing a nonempty field overrides that specific text. Rules are hidden until
the owner publishes at least one. No example rules are published.
Deploy the updated Worker first and verify roster preservation, then merge
the approved branch into main. The existing secret and KV binding remain unchanged.
`node tests/official-members-worker.test.mjs` includes About isolation, auth,
validation, public visibility and revision checks.

### About rules visibility and device approval
The first four legacy rules default to Public; the fifth and later legacy rules default to Members Only, without rewriting stored content. Each rule has its own explicit audience in the editor; moving/deleting rules preserves audience. Public API responses never include private rule content. Member responses are no-store and require a separate 256-bit device credential; the owner approves only its SHA-256 fingerprint. The member needs notification permission and an existing push subscription in the browser to see the pairing control; these browser checks are not proof of membership. The owner must confirm identity before approving and manually revoke access when membership ends. This uses the existing Cloudflare KV only; old notification authorization remains separate, so prior notification enablement does not automatically grant access. Approval/revocation can take up to a minute to propagate in KV. Users may need to approve again if browser/PWA storage is cleared. No notification is sent automatically on rule publishing.
