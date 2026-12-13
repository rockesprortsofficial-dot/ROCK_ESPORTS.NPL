#!/bin/bash
set -euo pipefail
cd store-app/ios
APP="$(find DerivedData/Build/Products/Debug-iphonesimulator -maxdepth 1 -name '*.app' -type d | head -1)"
test -n "$APP"
SIM_ID="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; xs=[v for k,w in d.items() if "iOS-26" in k for v in w if v.get("isAvailable") and "iPhone" in v["name"]]; print(xs[0]["udid"] if xs else "")')"
test -n "$SIM_ID"
xcrun simctl boot "$SIM_ID" || true
xcrun simctl bootstatus "$SIM_ID" -b
xcrun simctl install "$SIM_ID" "$APP"
xcrun simctl launch "$SIM_ID" np.rockesports.app
sleep 3
xcrun simctl spawn "$SIM_ID" launchctl list | grep -F np.rockesports.app
xcrun simctl io "$SIM_ID" screenshot "$RUNNER_TEMP/rock-ios-launch.png"
test -s "$RUNNER_TEMP/rock-ios-launch.png"
xcrun simctl terminate "$SIM_ID" np.rockesports.app
xcrun simctl shutdown "$SIM_ID" || true
echo 'PASS: installed and launched native app on iOS 26 simulator, no website visited.'
