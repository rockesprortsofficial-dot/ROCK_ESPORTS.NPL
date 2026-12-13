# Release test matrix
Pending native device tests (no store credentials needed):
- Android build API 36, launch and back navigation on Android 12/16; iOS Xcode 26 on iPhone/iPad.
- Offline native planner create/edit/delete and restart; long strings; rotated layout; device locale/time; calendar/reminder permission denial.
- 10 portal shortcuts open exact same HTTPS ROCK domain; both platforms use system browser/Safari; no web credentials copied into native source. Verify responsive pages and existing owner privileges.
- TDM/Classic/WOW Results, registration, Community, owner access, live broadcast/meeting audio and camera, browser notifications. Verify only after authorized test accounts/devices, no public fake result.
- Privacy policy/account deletion, report/block/moderation, age rating and store compliance.
- Real store assets: app icon, 1024x500 Google feature graphic, at least two actual phone screenshots, required Apple device sizes.
- Verify no native API requests, no redundant Supabase uploads/tables; existing web usage remains conditional on website visits.
- Signed APK/AAB and iOS archive, offline and online tests, testers/feedback, store review. Never upload an untested production build.
