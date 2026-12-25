#!/bin/bash

# An update also runs this script; only clean up when the app really goes away.
case "$1" in
    remove|purge)
        if type update-alternatives >/dev/null 2>&1; then
            update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}' || true
        else
            rm -f '/usr/bin/${executable}'
        fi
        PROFILE='/etc/apparmor.d/${executable}'
        if [ -f "$PROFILE" ]; then
            apparmor_parser --remove "$PROFILE" 2>/dev/null || true
            rm -f "$PROFILE"
        fi
        ;;
esac
