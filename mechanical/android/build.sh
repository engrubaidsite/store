#!/bin/bash
# Builds android/out/Mechanical-unsigned.apk with the plain Android tools. The signing key is not in this repository.
set -e
cd "$(dirname "$0")"; SDK="${ANDROID_HOME:?}"; BT="$SDK/build-tools/$(ls "$SDK/build-tools" | grep -v rc | sort -V | tail -1)"; P="$SDK/platforms/$(ls "$SDK/platforms" | grep -E '^android-[0-9]+$' | sort -V | tail -1)/android.jar"
rm -rf out; mkdir -p out/classes out/assets out/dex; cp -r ../app/index.html ../app/books out/assets/
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -o out/base.apk -I "$P" --manifest AndroidManifest.xml -A out/assets out/res.zip --auto-add-overlay
javac -nowarn -source 8 -target 8 -classpath "$P" -d out/classes $(find java -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$P" --output out/dex $(find out/classes -name '*.class')
(cd out/dex && zip -q -X ../base.apk classes.dex)
"$BT/zipalign" -f -p 4 out/base.apk out/Mechanical-unsigned.apk
cp "$BT/lib/apksigner.jar" out/
ls -la out
