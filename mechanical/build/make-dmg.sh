#!/bin/bash
# make-dmg.sh <folder with Mechanical.app> <file.dmg>: signs the app for this computer type and packs it.
set -e
A="$1/Mechanical.app"; rm -rf /tmp/dmg && mkdir /tmp/dmg
codesign --force --deep --sign - "$A" && codesign --verify --deep --strict "$A"
cp -R "$A" /tmp/dmg/ && ln -s /Applications /tmp/dmg/Applications
cat > "/tmp/dmg/How to open.txt" <<'T'
Mechanical for Mac

1. Drag Mechanical onto the Applications folder.
2. Open Applications and double click Mechanical.
3. The first time, macOS says it cannot check the app. This is normal, because
   the app is not from the App Store.
   macOS 15 or newer: open System Settings > Privacy & Security, scroll down
   and press "Open Anyway" next to Mechanical.
   Older macOS: hold Control, click Mechanical, choose Open, then Open again.
4. After that it opens like any other app. It works without internet.

Made by Ubaid UR Rehman, urubaid.site
T
for i in 1 2 3; do hdiutil create -volname "Mechanical" -srcfolder /tmp/dmg -ov -format UDZO "$2" && break; sleep 5; done
