# Build and release — no store submission by default
## Android
Install Android Studio or JDK 17, Android SDK platform 36, build-tools, and Gradle 8.13. Set ANDROID_HOME and JAVA_HOME. Open android/ in Android Studio (or run Gradle 8.13 in that folder).
gradle :app:assembleDebug
APK: android/app/build/outputs/apk/debug/app-debug.apk
gradle :app:bundleRelease
AAB: android/app/build/outputs/bundle/release/app-release.aab (unsigned unless private ROCK_KEYSTORE, ROCK_KEYSTORE_PASSWORD, ROCK_KEY_ALIAS, ROCK_KEY_PASSWORD are supplied in the local environment).
Never commit signing credentials. Use Google Play App Signing with a backed-up upload key; create/reuse the correct key after confirming the final package ID. Do not distribute debug APK as production.
Target SDK 36; min SDK 26. Recheck required API on submission day.

## iOS
On a Mac with current Xcode 26+ and XcodeGen (brew install xcodegen), enter ios/ and run xcodegen generate.
Unsigned simulator build:
xcodebuild -project ROCKEsports.xcodeproj -scheme ROCKEsports -configuration Debug -sdk iphonesimulator -derivedData DerivedData CODE_SIGNING_ALLOWED=NO build
For distribution select verified Apple Developer Team in Signing & Capabilities, select a real device destination or Any iOS Device and use Product > Archive. Use organizer to validate, TestFlight, then submit manually. Do not bypass signing or review.
The source uses local AppStorage and local notifications; audit the privacy manifest/required-reason APIs and app privacy labels for all website traffic before archive. No secret, development team or certificates are included.
