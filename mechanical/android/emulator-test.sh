#!/bin/bash
# Installs the signed app in an emulator, designs a gearbox and checks that a PDF lands in Downloads.
set -x
adb() { timeout 60 adb "$@"; }   # a frozen emulator must not block the test
adb install -r mechanical/android/Mechanical.apk || exit 1
adb shell settings put global hide_error_dialogs 1
adb shell pm grant com.urfrequency.mechanical android.permission.WRITE_EXTERNAL_STORAGE; adb shell pm grant com.urfrequency.mechanical android.permission.READ_EXTERNAL_STORAGE; adb shell dumpsys package com.urfrequency.mechanical | grep -i STORAGE; adb shell getprop ro.build.version.sdk
adb logcat -c; adb shell am start -W -n com.urfrequency.mechanical/.MainActivity; sleep 20
adb exec-out screencap -p > a1.png
tap() { for k in $(seq 1 14); do adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb pull /sdcard/u.xml u.xml >/dev/null; P=$(python3 - "$1" <<'P'
import re,sys
s=open('u.xml').read()
for m in re.finditer(r'<node[^>]*>',s):
    n=m.group(0)
    t=re.search(r' text="([^"]*)"',n).group(1); d=re.search(r'content-desc="([^"]*)"',n).group(1)
    if sys.argv[1] in (t.strip(),d.strip()) or t.startswith(sys.argv[1]+' ') or d.startswith(sys.argv[1]+' '):
        a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups()))
        if a[3]-a[1]>20 and a[1]<2150: print((a[0]+a[2])//2,(a[1]+a[3])//2); break
P
); [ -n "$P" ] && { echo "TAP $1 $P"; adb shell input tap $P; sleep 3; return 0; }; adb shell input swipe 500 1500 500 1000 600; sleep 3; adb get-state >/dev/null 2>&1 || { echo OFFLINE; exit 1; }; done; grep -o 'text="[^"]\+"' u.xml | head -60; echo "NOT FOUND $1"; return 1; }
tap Gears && tap Helical && tap "Gear Drawing" && tap CAD && tap "Gear box" && tap "Load example"; sleep 3; adb exec-out screencap -p > a2.png
tap "Download PDF"; adb exec-out screencap -p > a2.png; sleep 9; adb shell input keyevent 4; sleep 2; tap Hydraulics; tap More; tap Books; tap "1 Fundamentals"; sleep 5; adb exec-out screencap -p > a3.png; sleep 12
adb shell ls -la "/sdcard/Download/Mechanical/" | tee ls.txt
adb logcat -d | grep -iE "CONSOLE|FATAL|AndroidRuntime" | tail -20
adb shell input keyevent 4; sleep 2; adb shell input keyevent 4; sleep 2; adb shell pidof com.urfrequency.mechanical || echo "closed"
sudo apt-get install -y -q webp >/dev/null 2>&1; for i in a1 a2 a3; do cwebp -quiet -resize 360 0 -q 40 $i.png -o $i.webp; echo "IMG $i $(base64 -w0 $i.webp)"; done
grep -q "\.pdf" ls.txt && echo "ANDROID TEST OK" || exit 1
