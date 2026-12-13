# ROCK ESPORTS — App Store र Google Play तयारी
तयारी मिति: 13 डिसेम्बर 2026 (JST)

## अहिलेको अवस्था
- हालको वेबसाइट PWA हो; manifest र offline shell पहिले नै छन्। नयाँ package वेब साइटको नक्कल होइन: निजी offline match planner (नाम, TDM/Classic/WOW, मिति, score, notes), खेलको स्थानीय calendar/reminder, र ROCK को आधिकारिक portal खोल्ने मूल native app को स्रोत छ।
- Android र iOS को प्रस्तावित application/bundle identifier: np.rockesports.app (दुवै console मा उपलब्धता जाँच नगरेसम्म आरक्षित होइन)।
- Android मा आधिकारिक वेबसाइट फोनको browser बाट खुल्छ; iOS मा Safari view बाट। यसबाट existing login, media, website permissions बदलिँदैनन्। Google/Meta/TikTok login र owner push, camera/mic व्यवहार वास्तविक फोनमा परीक्षण नभएसम्म store description मा दाबी नगर्ने।
- Supabase मा नयाँ table, bucket, photo, realtime subscription, polling, analytics, वा duplicate account बनाइएको छैन। Planner स्थानीय device मा; app ले existing website खोल्दा मात्र पहिलेकै सामान्य website traffic हुन्छ। प्रयोगकर्ता बढ्दा existing traffic बढ्न सक्ने भएकाले पूर्ण शून्य usage दाबी नगरौं।
- वेबसाइट main branch, Owner Edit, Results, Group Division र Live Broadcast मा कुनै परिवर्तन छैन। 
- यो स्रोत र release preparation package हो; signed AAB/IPA होइन। Windows मा SDK/JDK र Xcode उपलब्ध नभएसम्म native build/device QA बाँकी छ।

## पैसा नतिरी गर्न मिल्ने
1. Android Studio (JDK 17 + Android SDK 36) सेटअप, Gradle 8.13; वास्तविक Android फोन वा emulator मा source build।
2. Mac अथवा macOS CI उपलब्ध भएपछि Xcode 26+ र XcodeGen बाट iOS project बनाउने र simulator मा build। Mac नभए hosted CI को quota/कार्यान्वयन लागत अग्रिम जाँच; कुनै paid service स्वतः सुरु नगर्ने।
3. Native planner को create, edit, delete, app restart, offline, date/time र calendar/reminders परीक्षण; वेबसाइटका सार्वजनिक links, login, camera/mic, notifications, registration र owner-only सुरक्षा वास्तविक device मा परीक्षण।
4. App icon, feature graphic, वास्तविक device screenshots र listing text तयार। परीक्षणमा synthetic data मात्र प्रयोग गर्ने; वास्तविक सदस्यको फोटो/नाम screenshot मा नदेखाउने।
5. Privacy, account deletion, Community/Chat UGC moderation (report, block, moderation, contact), age rating, third-party media, tournament fee/prize र store terms वास्तविक implementation अनुसार समीक्षा। App Store guideline 4.2 अनुसार meaningful native feature आवश्यक; planner उपयोगी सुविधा हो तर approval ग्यारेन्टी होइन।
6. Google/Apple developer account type कानुनी स्थितिअनुसार छान्नु। Individual account मा नाम store मा सार्वजनिक हुन सक्छ; registered organization भए मात्र organization खाताको प्रमाण/D-U-N-S प्रयोग गर्ने।
7. Paid account नबनाई source तथा metadata सुरक्षित राख्नु।

## पैसा हुँदा
Google Play: https://play.google.com/console/ — साधारण शुल्क USD 25 एकपटक, स्थानीय कर वा रकम फरक हुन सक्छ। आफ्नो परिचय/खाता verification, terms र payment आफैँ पूरा गर्नु। Play App Signing, upload signing key, production applicationId, signed AAB, data safety, content rating, screenshots, review। नयाँ personal account का लागि 12 testers लगातार कम्तीमा 14 दिन closed testing र production access आवेदन आवश्यक। त्यसपछि मात्र review/release।
Apple: https://developer.apple.com/programs/enroll/ — साधारण शुल्क USD 99 प्रति वर्ष, क्षेत्रीय मूल्य फरक हुन सक्छ। Apple Account, 2FA, team, identity, terms र payment आफैँ पूरा गर्नु। App Store Connect record, team, bundle ID, signing, archive + TestFlight, privacy labels, age rating, screenshots र App Review। 2026 मा Xcode 26/SDK 26 वा पछिल्लो आवश्यक। Review पास भएपछि मात्र store मा release।
पैसा तिरेको दिन store मा app देखिन्छ भनेर ग्यारेन्टी गर्न मिल्दैन।

## release रोकिनुपर्ने अवस्था
- signed Android AAB/Apple IPA वा Xcode archive बनाइएको/वास्तविक device मा परीक्षण गरिएको छैन।
- current public privacy policy link र account deletion in-app/web link प्रमाणित छैन। Privacy/Deletion draft लाई final policy मानेर upload नगर्नु; backend मा deletion र moderation सत्यापित गर्नु।
- Google/Apple credentials वा certificate उपलब्ध छैन; नचाहिने key/chat मा नपठाउनु।
- Play testing, Apple review अथवा account verification बाँकी। Developer account registration fee बाहेक कुनै खर्च गर्नुअघि owner अनुमति।

## आधिकारिक स्रोत
https://support.google.com/googleplay/android-developer/answer/14151465
https://support.google.com/googleplay/android-developer/answer/11926878
https://support.google.com/googleplay/android-developer/answer/13327111
https://developer.apple.com/programs/enroll/
https://developer.apple.com/app-store/review/guidelines/
https://developer.apple.com/support/upcoming-requirements/requirement-20260428a
